import { and, count, eq, gte, lte } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { publicEvent } from "@/lib/event-filters";
import { addDays, dateRange, listDays, todayIso } from "@/lib/format";
import { audit, notifyAdmins } from "@/lib/notify";
import { manualPayments } from "@/lib/payment-mode";
import { hit, LIMITS } from "@/lib/rate-limit";
import { mailTeam } from "@/lib/team-mail";
import { slugify } from "./admin";
import { BookingError, getCompanyBooking } from "./booking";

/**
 * « Ajouter un événement » : une entreprise propose un salon ou une foire absent du calendrier.
 * Le salon reste en attente (non publié, invisible des autres entreprises) jusqu'à la validation de l'équipe
 * Stand-By. L'entreprise peut continuer sa réservation dessus ; l'envoi à l'équipe attend la validation.
 */

export type ProposalInput = {
  name: string;
  kind: "salon" | "foire";
  city: string;
  venue?: string;
  startsOn: string;
  endsOn: string;
  setupOn?: string | null;
  siteUrl?: string;
  sector?: string;
  note?: string;
};

export const MAX_PENDING_PROPOSALS = 5;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function siteUrl(v: string | undefined): string | null {
  const t = v?.trim();
  if (!t) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    return url.toString().slice(0, 300);
  } catch {
    throw new BookingError("Adresse du site officiel invalide.");
  }
}

/** Mots génériques ignorés pour reconnaître un même salon sous deux noms (« Foire internationale de Caen » = « Foire de Caen »). */
const GENERIC = new Set(
  "de du des la le les l d et en a au aux sur salon salons foire foires internationale international internationaux nationale national expo exposition edition the of fair show trade".split(" "),
);

/** Mots significatifs d'un nom : sans accents, ponctuation, année ni mots génériques. */
const words = (v: string) =>
  new Set(
    slugify(v.replace(/\b(19|20)\d{2}\b/g, ""))
      .split("-")
      .filter((w) => w.length > 1 && !GENERIC.has(w)),
  );

/** Deux noms désignent le même salon si les mots significatifs de l'un sont tous dans l'autre. */
function sameName(a: string, b: string) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  return [...small].every((w) => big.has(w));
}

export async function proposeEvent(
  db: Db,
  ctx: { companyId: string; userId: string; bookingId?: string | null },
  input: ProposalInput,
): Promise<{ eventId: string; slug: string; bookingId: string | null }> {
  const name = input.name.trim().replace(/\s+/g, " ").slice(0, 120);
  const city = input.city.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!name || !city || !ISO.test(input.startsOn) || !ISO.test(input.endsOn)) {
    throw new BookingError("Indiquez le nom, la ville et les dates du salon.");
  }
  if (input.endsOn < input.startsOn) throw new BookingError("Dates du salon invalides : la fermeture doit suivre l’ouverture.");
  const today = todayIso();
  if (input.startsOn < today || input.startsOn > addDays(today, 730)) throw new BookingError("Le salon doit avoir lieu dans les deux prochaines années.");
  if (listDays(input.startsOn, input.endsOn).length > 31) throw new BookingError("Un salon dure 31 jours au maximum.");
  const setupOn = input.setupOn?.trim() || null;
  if (setupOn && (!ISO.test(setupOn) || setupOn >= input.startsOn)) throw new BookingError("Le montage doit précéder l’ouverture du salon.");
  const url = siteUrl(input.siteUrl);

  // déjà au calendrier ? même nom (hors année) et même ville, sur des dates qui se chevauchent
  const overlapping = await db
    .select({ name: s.events.name, city: s.events.city, slug: s.events.slug })
    .from(s.events)
    .where(and(publicEvent(), lte(s.events.startsOn, input.endsOn), gte(s.events.endsOn, input.startsOn)));
  const sameEvent = (e: { name: string; city: string }) => slugify(e.city) === slugify(city) && sameName(e.name, name);
  if (overlapping.some(sameEvent)) throw new BookingError("Ce salon est déjà au calendrier : choisissez-le dans la liste.");

  const mine = await db
    .select({ name: s.events.name, city: s.events.city })
    .from(s.events)
    .where(and(eq(s.events.submittedByCompanyId, ctx.companyId), eq(s.events.reviewStatus, "en_attente")));
  if (mine.some(sameEvent)) throw new BookingError("Vous avez déjà proposé ce salon : il est en attente de validation par l’équipe Stand-By.");
  if (mine.length >= MAX_PENDING_PROPOSALS) {
    throw new BookingError("Vous avez déjà 5 salons en attente de validation : l’équipe Stand-By revient vers vous rapidement.");
  }
  await hit(db, `event-proposal:company:${ctx.companyId}`, LIMITS.eventProposal);
  await hit(db, `event-proposal:user:${ctx.userId}`, LIMITS.eventProposal);

  const booking = ctx.bookingId ? await getCompanyBooking(db, ctx.bookingId, ctx.companyId) : null;
  if (ctx.bookingId && (!booking || booking.status !== "brouillon")) throw new BookingError("Réservation introuvable.");

  const [company] = await db.select().from(s.companies).where(eq(s.companies.id, ctx.companyId));
  let slug = slugify(`${name}-${input.startsOn.slice(0, 4)}`);
  const [dup] = await db.select({ n: count() }).from(s.events).where(eq(s.events.slug, slug));
  if (dup.n > 0) slug = `${slug}-${Date.now().toString(36)}`;
  const [event] = await db
    .insert(s.events)
    .values({
      slug,
      name,
      kind: input.kind === "foire" ? "foire" : "salon",
      city,
      venue: input.venue?.trim().slice(0, 120) || null,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      setupOn,
      sector: input.sector?.trim().slice(0, 80) || company?.sector?.trim() || "À préciser",
      siteUrl: url,
      published: false,
      reviewStatus: "en_attente",
      submittedByCompanyId: ctx.companyId,
      submittedBy: ctx.userId,
      proposalNote: input.note?.trim().slice(0, 1000) || null,
    })
    .returning();

  if (booking) {
    // le salon proposé devient celui de la réservation en cours (jours d'ouverture, sélection relancée)
    if (booking.eventId !== event.id) {
      await db.delete(s.assignments).where(and(eq(s.assignments.bookingId, booking.id), eq(s.assignments.status, "selectionne")));
    }
    await db.update(s.bookings).set({ eventId: event.id, days: listDays(event.startsOn, event.endsOn) }).where(eq(s.bookings.id, booking.id));
  }

  const when = dateRange(event.startsOn, event.endsOn);
  await notifyAdmins(db, {
    title: "Salon proposé à valider",
    body: `${company?.name ?? "Une entreprise"} propose « ${event.name} » (${event.city}, ${when}). À vérifier et valider avant l’envoi de sa réservation.`,
    link: "/admin/salons/propositions",
    // en mode manuel, l'équipe reçoit déjà l'e-mail détaillé ci-dessous
    email: !manualPayments(),
  });
  await mailTeam(
    db,
    `Salon proposé : ${event.name}`,
    [
      `${company?.name ?? "Une entreprise"} propose un ${event.kind} absent du calendrier.`,
      `Nom : ${event.name}`,
      `Ville : ${event.city}${event.venue ? ` · ${event.venue}` : ""}`,
      `Dates : ${when}${event.setupOn ? ` (montage le ${event.setupOn})` : ""}`,
      `Site : ${event.siteUrl ?? "non indiqué"}`,
      event.proposalNote ? `Message : ${event.proposalNote}` : null,
      booking ? `Réservation en cours : ${booking.ref}` : null,
    ],
    "/admin/salons/propositions",
  );
  await audit(db, ctx.userId, "event.propose", "event", event.id, { name: event.name, booking: booking?.ref ?? null });
  return { eventId: event.id, slug: event.slug, bookingId: booking?.id ?? null };
}

/** Salons proposés par une entreprise (espace entreprise), du plus récent au plus ancien. */
export async function companyProposals(db: Db, companyId: string) {
  return db
    .select({
      id: s.events.id,
      slug: s.events.slug,
      name: s.events.name,
      city: s.events.city,
      startsOn: s.events.startsOn,
      endsOn: s.events.endsOn,
      reviewStatus: s.events.reviewStatus,
      reviewNote: s.events.reviewNote,
      createdAt: s.events.createdAt,
    })
    .from(s.events)
    .where(eq(s.events.submittedByCompanyId, companyId))
    .orderBy(s.events.createdAt);
}
