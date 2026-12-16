import { and, count, countDistinct, eq, gte, inArray, sql, sum } from "drizzle-orm";
import { assertPublicUrl, checkSvg, sniffImage } from "@/lib/remote-image";
import { listDays, todayIso } from "@/lib/format";
import { publicEvent } from "@/lib/event-filters";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { PRICING_DEFAULTS } from "@/lib/domain";
import { imageSize } from "@/lib/logo";
import { audit, notify } from "@/lib/notify";
import { putFile, deleteFile } from "@/lib/storage";

export class AdminError extends Error {}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Adresse web d'un salon : http(s) uniquement (pas de « javascript: » dans un lien affiché aux exposants). */
function httpUrl(v: string | null | undefined): string | null {
  const t = v?.trim();
  if (!t) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString();
  } catch {
    throw new AdminError(`Adresse web invalide : ${t}`);
  }
}

export function slugify(v: string) {
  return v
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export type EventInput = {
  name: string;
  kind: "salon" | "foire";
  city: string;
  venue?: string;
  startsOn: string;
  endsOn: string;
  setupOn?: string | null;
  sector: string;
  specialty?: string | null;
  siteUrl?: string | null;
  color?: string;
  published: boolean;
  verified: boolean;
  logoAuthorized: boolean;
  /** date de vérification sur le site officiel (import), sinon aujourd'hui si `verified` */
  verifiedOn?: string | null;
  /** logo officiel à télécharger (import, fiche du salon) ; absent = inchangé */
  logoSourceUrl?: string | null;
};

function checkEvent(e: EventInput) {
  if (!e.name.trim() || !e.city.trim() || !e.sector.trim()) throw new AdminError("Nom, ville et secteur sont obligatoires.");
  if (!ISO.test(e.startsOn) || !ISO.test(e.endsOn) || e.endsOn < e.startsOn) throw new AdminError("Dates invalides (format AAAA-MM-JJ, fin après début).");
  if (e.setupOn && (!ISO.test(e.setupOn) || e.setupOn >= e.startsOn)) throw new AdminError("Le montage doit précéder l’ouverture.");
}

export async function saveEvent(db: Db, adminId: string, id: string | null, e: EventInput, logo?: { data: Buffer; name: string } | null) {
  checkEvent(e);
  const values = {
    name: e.name.trim(),
    kind: e.kind,
    city: e.city.trim(),
    venue: e.venue?.trim() || null,
    startsOn: e.startsOn,
    endsOn: e.endsOn,
    setupOn: e.setupOn || null,
    sector: e.sector.trim(),
    specialty: e.specialty || null,
    siteUrl: httpUrl(e.siteUrl),
    color: /^#[0-9a-fA-F]{6}$/.test(e.color ?? "") ? e.color! : "#FFCD4A",
    published: e.published,
    verifiedOn: e.verifiedOn && ISO.test(e.verifiedOn) ? e.verifiedOn : e.verified ? new Date().toISOString().slice(0, 10) : null,
    logoAuthorized: e.logoAuthorized,
    ...(e.logoSourceUrl !== undefined ? { logoSourceUrl: e.logoSourceUrl?.trim() || null, logoFetchError: null } : {}),
  };
  let eventId = id;
  if (id) {
    const [cur] = await db.select().from(s.events).where(eq(s.events.id, id));
    if (!cur) throw new AdminError("Salon introuvable.");
    await db
      .update(s.events)
      // un salon proposé par une entreprise n'est publié que par « Valider et publier » (Salons proposés)
      .set({ ...values, published: cur.reviewStatus === "valide" ? values.published : false, verifiedOn: e.verified ? (cur.verifiedOn ?? values.verifiedOn) : null })
      .where(eq(s.events.id, id));
  } else {
    let slug = slugify(`${e.name}-${e.startsOn.slice(0, 4)}`);
    const [dup] = await db.select({ id: s.events.id }).from(s.events).where(eq(s.events.slug, slug));
    if (dup) slug = `${slug}-${Date.now().toString(36)}`;
    const [created] = await db.insert(s.events).values({ slug, ...values }).returning();
    eventId = created.id;
  }
  if (logo) await storeEventLogo(db, eventId!, logo.data, (logo.name.split(".").pop() ?? "").toLowerCase());
  await audit(db, adminId, id ? "event.update" : "event.create", "event", eventId!, { name: values.name });
  return eventId!;
}

type EventRow = typeof s.events.$inferSelect;

/** Prévient l'entreprise qui a proposé le salon (lien vers sa réservation en cours quand le salon est validé). */
async function notifyProposer(db: Db, e: EventRow, text: Parameters<typeof notify>[2] extends infer N ? (N extends { t: infer T } ? T : never) : never, validated: boolean) {
  if (!e.submittedByCompanyId) return;
  const [c] = await db.select({ ownerId: s.companies.ownerId }).from(s.companies).where(eq(s.companies.id, e.submittedByCompanyId));
  if (!c) return;
  let link = "/entreprise";
  if (validated) {
    const [draft] = await db
      .select({ id: s.bookings.id })
      .from(s.bookings)
      .where(and(eq(s.bookings.eventId, e.id), eq(s.bookings.companyId, e.submittedByCompanyId), eq(s.bookings.status, "brouillon")))
      .limit(1);
    link = draft ? `/reserver/${draft.id}/recap` : `/reserver/nouveau?salon=${e.slug}`;
  }
  await notify(db, c.ownerId, { t: text, link });
}

/** Salon proposé par une entreprise : vérifié par l'équipe, il est publié et la réservation peut partir. */
export async function validateProposedEvent(db: Db, adminId: string, id: string, opts: { verified: boolean }) {
  const [e] = await db.select().from(s.events).where(eq(s.events.id, id));
  if (!e) throw new AdminError("Salon introuvable.");
  if (e.reviewStatus !== "en_attente") throw new AdminError("Ce salon n’est plus en attente de validation.");
  await db
    .update(s.events)
    .set({ reviewStatus: "valide", published: true, reviewNote: null, reviewedAt: new Date(), reviewedBy: adminId, ...(opts.verified ? { verifiedOn: todayIso() } : {}) })
    .where(eq(s.events.id, id));
  await audit(db, adminId, "event.validate", "event", id, { name: e.name });
  await notifyProposer(db, e, (n) => n.eventValidated({ name: e.name }), true);
}

/**
 * Salon proposé refusé, avec un motif transmis à l'entreprise. Doublon d'un salon publié : les réservations en cours
 * y sont rattachées (jours d'ouverture du salon existant, sélection relancée).
 */
export async function refuseProposedEvent(db: Db, adminId: string, id: string, reason: string, replacementId?: string | null) {
  const motive = reason.trim().slice(0, 500);
  if (!motive) throw new AdminError("Indiquez le motif du refus : il est transmis à l’entreprise.");
  const [e] = await db.select().from(s.events).where(eq(s.events.id, id));
  if (!e) throw new AdminError("Salon introuvable.");
  if (e.reviewStatus !== "en_attente") throw new AdminError("Ce salon n’est plus en attente de validation.");
  let replacement: EventRow | null = null;
  if (replacementId) {
    [replacement] = await db.select().from(s.events).where(and(eq(s.events.id, replacementId), publicEvent()));
    if (!replacement) throw new AdminError("Salon de remplacement introuvable ou non publié.");
    const drafts = await db.select({ id: s.bookings.id }).from(s.bookings).where(and(eq(s.bookings.eventId, id), eq(s.bookings.status, "brouillon")));
    for (const d of drafts) {
      await db.delete(s.assignments).where(and(eq(s.assignments.bookingId, d.id), eq(s.assignments.status, "selectionne")));
      await db.update(s.bookings).set({ eventId: replacement.id, days: listDays(replacement.startsOn, replacement.endsOn) }).where(eq(s.bookings.id, d.id));
    }
  }
  await db.update(s.events).set({ reviewStatus: "refuse", published: false, reviewNote: motive, reviewedAt: new Date(), reviewedBy: adminId }).where(eq(s.events.id, id));
  await audit(db, adminId, "event.refuse", "event", id, { name: e.name, replacement: replacement?.name ?? null });
  const name = replacement?.name ?? null;
  await notifyProposer(db, e, (n) => n.eventRefused({ name: e.name, reason: motive, replacement: name }), false);
}

/**
 * Enregistre le logo d'un salon (dépôt dans l'admin ou téléchargement depuis le site de l'organisateur) : dimensions
 * lues pour la règle d'affichage (LOGO_RULES), ancien fichier supprimé.
 */
export async function storeEventLogo(db: Db, eventId: string, data: Buffer, ext: string) {
  const size = imageSize(data, ext);
  if (!size) throw new AdminError("Logo illisible : déposez un PNG, JPG, WebP ou SVG valide.");
  const [cur] = await db.select({ logoPath: s.events.logoPath }).from(s.events).where(eq(s.events.id, eventId));
  const key = `public/events/${eventId}-${Date.now()}.${ext}`;
  await putFile(key, data, `logo.${ext}`);
  await db
    .update(s.events)
    .set({ logoPath: key, logoWidth: Math.round(size.width), logoHeight: Math.round(size.height), logoFetchError: null })
    .where(eq(s.events.id, eventId));
  if (cur?.logoPath && cur.logoPath !== key) await deleteFile(cur.logoPath).catch(() => undefined);
  return size;
}

/** Retrait du logo (par exemple à la demande de l'organisateur) : le nom du salon s'affiche sur sa couleur. */
export async function removeEventLogo(db: Db, adminId: string, id: string) {
  const [cur] = await db.select({ logoPath: s.events.logoPath }).from(s.events).where(eq(s.events.id, id));
  // l'adresse source est oubliée aussi : le logo ne revient pas à la prochaine récupération automatique
  await db.update(s.events).set({ logoPath: null, logoWidth: null, logoHeight: null, logoSourceUrl: null, logoFetchError: null }).where(eq(s.events.id, id));
  if (cur?.logoPath) await deleteFile(cur.logoPath).catch(() => undefined);
  await audit(db, adminId, "event.logo_remove", "event", id);
}

const COMPANY_LOGO_MAX_BYTES = 2 * 1024 * 1024;

/**
 * Logo de référence d'une entreprise, enregistré par l'équipe avec son accord écrit (`reference` : case cochée).
 * Le logo s'affiche sur le profil public des commerciaux qui ont terminé une mission chez elle ; sans accord, il
 * reste enregistré mais n'est montré nulle part. Type lu dans les octets, SVG avec du code refusé, 2 Mo au plus.
 */
export async function setCompanyLogo(db: Db, adminId: string, companyId: string, input: { logo?: { data: Buffer } | null; reference: boolean }) {
  const [cur] = await db
    .select({ id: s.companies.id, logoPath: s.companies.logoPath, logoReferenceAt: s.companies.logoReferenceAt })
    .from(s.companies)
    .where(eq(s.companies.id, companyId));
  if (!cur) throw new AdminError("Entreprise introuvable.");
  let logo: { logoPath: string; logoWidth: number; logoHeight: number } | null = null;
  if (input.logo) {
    const { data } = input.logo;
    if (data.length > COMPANY_LOGO_MAX_BYTES) throw new AdminError("Logo trop lourd : 2 Mo au maximum.");
    const ext = sniffImage(data);
    if (!ext) throw new AdminError("Logo illisible : déposez un PNG, JPG, WebP ou SVG valide.");
    if (ext === "svg") {
      try {
        checkSvg(data.toString("utf8"));
      } catch {
        throw new AdminError("SVG refusé : il contient du code.");
      }
    }
    const size = imageSize(data, ext);
    if (!size) throw new AdminError("Logo illisible : déposez un PNG, JPG, WebP ou SVG valide.");
    const key = `public/companies/${companyId}-${Date.now()}.${ext}`;
    await putFile(key, data, `logo.${ext}`);
    logo = { logoPath: key, logoWidth: Math.round(size.width), logoHeight: Math.round(size.height) };
  }
  if (input.reference && !logo && !cur.logoPath) throw new AdminError("Ajoutez d’abord le logo de l’entreprise.");
  await db
    .update(s.companies)
    .set({
      ...(logo ?? {}),
      // la date de l'accord est gardée tant que la case reste cochée
      logoReferenceAt: input.reference ? (cur.logoReferenceAt ?? new Date()) : null,
    })
    .where(eq(s.companies.id, companyId));
  if (logo && cur.logoPath && cur.logoPath !== logo.logoPath) await deleteFile(cur.logoPath).catch(() => undefined);
  await audit(db, adminId, "company.logo", "company", companyId, { logo: Boolean(logo), reference: input.reference });
}

/** Retrait du logo d'une entreprise (et de son accord) : il disparaît des profils publics. */
export async function removeCompanyLogo(db: Db, adminId: string, companyId: string) {
  const [cur] = await db.select({ logoPath: s.companies.logoPath }).from(s.companies).where(eq(s.companies.id, companyId));
  if (!cur) throw new AdminError("Entreprise introuvable.");
  await db.update(s.companies).set({ logoPath: null, logoWidth: null, logoHeight: null, logoReferenceAt: null }).where(eq(s.companies.id, companyId));
  if (cur.logoPath) await deleteFile(cur.logoPath).catch(() => undefined);
  await audit(db, adminId, "company.logo_remove", "company", companyId);
}

/** Import CSV (séparateur ; ou ,) : nom;type;ville;debut;fin;montage;secteur;specialite;site */
export async function importEventsCsv(db: Db, adminId: string, text: string) {
  // les lignes vides sont ignorées, mais gardent leur numéro : « Ligne 6 » est la ligne 6 du fichier (ou d'Excel)
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .map((line, i) => ({ line, n: i + 1 }))
    .filter(({ line }) => line.trim());
  if (lines.length < 2) throw new AdminError("Le fichier doit contenir une ligne d’en-têtes et au moins un salon.");
  const sep = lines[0].line.includes(";") ? ";" : ",";
  const head = lines[0].line.split(sep).map((h) => slugify(h));
  const col = (row: string[], ...names: string[]) => {
    const i = head.findIndex((h) => names.includes(h));
    return i >= 0 ? (row[i] ?? "").trim().replace(/^"|"$/g, "") : "";
  };
  const errors: string[] = [];
  const warnings: string[] = [];
  const createdIds: string[] = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const { line, n } of lines.slice(1)) {
    const row = line.split(sep);
    const kind = slugify(col(row, "type", "kind")) === "foire" ? "foire" : "salon";
    const name = col(row, "nom", "name");
    const startsOn = col(row, "debut", "date-debut", "start");
    // ré-import du même fichier (par exemple après une interruption) : les salons déjà créés sont ignorés
    if (name && ISO.test(startsOn)) {
      const [dup] = await db.select({ id: s.events.id }).from(s.events).where(eq(s.events.slug, slugify(`${name}-${startsOn.slice(0, 4)}`)));
      if (dup) {
        warnings.push(`Ligne ${n} : déjà au calendrier, ignorée`);
        continue;
      }
    }
    let logoSourceUrl: string | null = null;
    const logo = col(row, "logo-url", "logo");
    if (logo) {
      try {
        logoSourceUrl = assertPublicUrl(logo).toString();
      } catch (e) {
        warnings.push(`Ligne ${n} : logo ignoré (${e instanceof Error ? e.message : "adresse invalide"})`);
      }
    }
    const checked = col(row, "verifie-le", "verified-on");
    try {
      const id = await saveEvent(db, adminId, null, {
        name,
        kind,
        city: col(row, "ville", "city"),
        venue: col(row, "lieu", "venue"),
        startsOn,
        endsOn: col(row, "fin", "date-fin", "end"),
        setupOn: col(row, "montage", "setup") || null,
        sector: col(row, "secteur", "sector"),
        specialty: col(row, "specialite", "specialty") || null,
        siteUrl: col(row, "site", "url") || null,
        published: true,
        verified: false,
        verifiedOn: ISO.test(checked) && checked <= today ? checked : null,
        logoAuthorized: false,
        logoSourceUrl,
      });
      createdIds.push(id);
    } catch (e) {
      errors.push(`Ligne ${n} : ${e instanceof Error ? e.message : "erreur"}`);
    }
  }
  return { created: createdIds.length, errors, warnings, createdIds };
}

export async function setPricing(db: Db, adminId: string, key: string, value: number, effectiveFrom: Date) {
  const def = PRICING_DEFAULTS[key];
  if (!def) throw new AdminError("Réglage inconnu.");
  if (!Number.isInteger(value) || value < 0 || (def.unit === "bps" && value > 10000) || (def.unit === "days" && value > 3650)) {
    throw new AdminError("Valeur invalide.");
  }
  await db.insert(s.pricingSettings).values({ key, value, effectiveFrom, createdBy: adminId });
  await audit(db, adminId, "pricing.set", "pricing", key, { value, effectiveFrom });
}

export async function dashboardStats(db: Db) {
  const byStatus = await db.select({ status: s.bookings.status, n: count() }).from(s.bookings).groupBy(s.bookings.status);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const [rev] = await db
    .select({ ht: sum(s.invoices.totalHtCents), fees: sum(s.invoices.serviceFeeCents), n: count() })
    .from(s.invoices)
    .where(gte(s.invoices.issuedAt, monthStart));
  const [allRev] = await db.select({ ht: sum(s.invoices.totalHtCents), fees: sum(s.invoices.serviceFeeCents) }).from(s.invoices);
  // les avoirs sont à la charge de la plateforme (la paie des commerciaux ne change pas) : déduits du CA et des commissions
  const [monthCredits] = await db.select({ ht: sum(s.creditNotes.totalHtCents) }).from(s.creditNotes).where(gte(s.creditNotes.issuedAt, monthStart));
  const [allCredits] = await db.select({ ht: sum(s.creditNotes.totalHtCents) }).from(s.creditNotes);
  const [disputed] = await db.select({ n: countDistinct(s.timesheets.assignmentId) }).from(s.timesheets).where(eq(s.timesheets.status, "conteste"));
  const [failedRefunds] = await db.select({ n: count() }).from(s.creditNotes).where(eq(s.creditNotes.refundStatus, "echoue"));
  // places non pourvues (refus, désistements sans remplaçant) sur les réservations à venir
  const open = await db
    .select({ id: s.bookings.id })
    .from(s.bookings)
    .where(and(inArray(s.bookings.status, ["envoyee", "partielle", "confirmee"]), sql`(select min(d) from unnest(${s.bookings.days}) as d) > current_date`));
  let unfilled = 0;
  if (open.length) {
    const ids = open.map((o) => o.id);
    const seats = await db.select({ bookingId: s.bookingPositions.bookingId, qty: sum(s.bookingPositions.qty) }).from(s.bookingPositions).where(inArray(s.bookingPositions.bookingId, ids)).groupBy(s.bookingPositions.bookingId);
    const taken = await db
      .select({ bookingId: s.assignments.bookingId, n: count() })
      .from(s.assignments)
      .where(and(inArray(s.assignments.bookingId, ids), inArray(s.assignments.status, ["proposee", "acceptee"])))
      .groupBy(s.assignments.bookingId);
    unfilled = seats.filter((x) => Number(x.qty) > (taken.find((t) => t.bookingId === x.bookingId)?.n ?? 0)).length;
  }
  const [pendingDocs] = await db.select({ n: count() }).from(s.freelancerDocuments).where(eq(s.freelancerDocuments.status, "en_attente"));
  const [proposalsPending] = await db.select({ n: count() }).from(s.events).where(eq(s.events.reviewStatus, "en_attente"));
  const [inReview] = await db.select({ n: count() }).from(s.freelancers).where(eq(s.freelancers.status, "en_revue"));
  const [validFreelancers] = await db.select({ n: count() }).from(s.freelancers).where(eq(s.freelancers.status, "valide"));
  const [companies] = await db.select({ n: count() }).from(s.companies);
  const [cards] = await db.select({ n: count() }).from(s.businessCards).where(eq(s.businessCards.status, "a_saisir"));
  const [failed] = await db.select({ n: count() }).from(s.payments).where(eq(s.payments.status, "echoue"));
  const [messages] = await db.select({ n: count() }).from(s.contactMessages).where(eq(s.contactMessages.handled, false));
  const [pendingPayouts] = await db
    .select({ n: count(), amount: sum(s.payouts.amountCents) })
    .from(s.payouts)
    .where(eq(s.payouts.status, "planifie"));
  const [upcoming] = await db
    .select({ n: count() })
    .from(s.events)
    .where(and(publicEvent(), gte(s.events.endsOn, new Date().toISOString().slice(0, 10))));
  return {
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])) as Record<string, number>,
    monthHt: Number(rev?.ht ?? 0) - Number(monthCredits?.ht ?? 0),
    monthFees: Number(rev?.fees ?? 0) - Number(monthCredits?.ht ?? 0),
    monthInvoices: rev?.n ?? 0,
    totalFees: Number(allRev?.fees ?? 0) - Number(allCredits?.ht ?? 0),
    totalHt: Number(allRev?.ht ?? 0) - Number(allCredits?.ht ?? 0),
    disputedHours: disputed.n,
    failedRefunds: failedRefunds.n,
    unfilledBookings: unfilled,
    pendingDocs: pendingDocs.n,
    pendingProposals: proposalsPending.n,
    inReview: inReview.n,
    validFreelancers: validFreelancers.n,
    companies: companies.n,
    cardsToTranscribe: cards.n,
    failedPayments: failed.n,
    unreadMessages: messages.n,
    pendingPayouts: pendingPayouts.n,
    pendingPayoutsCents: Number(pendingPayouts.amount ?? 0),
    upcomingEvents: upcoming.n,
  };
}

/**
 * Met un commercial à l'honneur (accueil « Nos meilleurs profils », page publique /profils), ou l'en retire.
 * Plusieurs profils peuvent l'être, les plus récents d'abord. Le commercial est prévenu ; son profil n'apparaît
 * qu'une fois son accord donné dans « Mon profil » (featuredFreelancers).
 */
export async function setFeaturedFreelancer(db: Db, adminId: string, freelancerId: string, featured: boolean) {
  const [f] = await db
    .select({
      id: s.freelancers.id,
      userId: s.freelancers.userId,
      status: s.freelancers.status,
      blockedReason: s.freelancers.blockedReason,
      featuredSince: s.freelancers.featuredSince,
    })
    .from(s.freelancers)
    .where(eq(s.freelancers.id, freelancerId));
  if (!f) throw new AdminError("Commercial introuvable.");
  if (!featured) {
    await db.update(s.freelancers).set({ featuredSince: null }).where(eq(s.freelancers.id, f.id));
    await audit(db, adminId, "freelancer.unfeatured", "freelancer", f.id);
    return;
  }
  if (f.status !== "valide" || f.blockedReason) throw new AdminError("Seul un profil validé et actif peut être mis à l’honneur.");
  if (f.featuredSince) return;
  await db.update(s.freelancers).set({ featuredSince: new Date() }).where(eq(s.freelancers.id, f.id));
  await audit(db, adminId, "freelancer.featured", "freelancer", f.id);
  await notify(db, f.userId, { t: (n) => n.featuredOnHome(), link: "/commercial/profil#profil-public" });
}

export async function markMessageHandled(db: Db, adminId: string, id: string) {
  await db.update(s.contactMessages).set({ handled: true }).where(eq(s.contactMessages.id, id));
  await audit(db, adminId, "message.handled", "contact_message", id);
}

export async function bookingsWithStatus(db: Db, statuses: string[]) {
  return db
    .select({ b: s.bookings, e: s.events, c: s.companies })
    .from(s.bookings)
    .leftJoin(s.events, eq(s.events.id, s.bookings.eventId))
    .innerJoin(s.companies, eq(s.companies.id, s.bookings.companyId))
    .where(statuses.length ? inArray(s.bookings.status, statuses as (typeof s.bookings.$inferSelect.status)[]) : sql`true`)
    .orderBy(sql`${s.bookings.createdAt} desc`)
    .limit(200);
}
