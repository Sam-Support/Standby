import { and, asc, avg, count, desc, eq, gte, inArray, isNotNull, isNull, max, sql } from "drizzle-orm";
import { bookableEvent, publicEvent } from "@/lib/event-filters";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { isRoleKey, type RoleKey } from "./domain";
import { listDays, todayIso } from "./format";
import { daysOverlap } from "./matching";
import { fileUrl } from "./storage";
import { logoFits } from "@/lib/logo";

export type EventCard = {
  id: string;
  slug: string;
  name: string;
  kind: "salon" | "foire";
  city: string;
  venue: string | null;
  startsOn: string;
  endsOn: string;
  setupOn: string | null;
  sector: string;
  specialty: string | null;
  siteUrl: string | null;
  color: string;
  logoUrl: string | null;
  available: number;
  /** salon proposé par l'entreprise elle-même, en attente de validation par l'équipe */
  pending: boolean;
};

/**
 * Événements à venir visibles de tous (publiés et validés), avec le nombre de profils validés libres sur leurs dates.
 * `includePendingFor` : ajoute les salons proposés par cette entreprise et encore en attente (choix du salon).
 */
export async function upcomingEvents(
  db: Db,
  opts: { limit?: number; kind?: "salon" | "foire"; from?: string; includePendingFor?: string } = {},
): Promise<EventCard[]> {
  const from = opts.from ?? todayIso();
  const rows = await db
    .select()
    .from(s.events)
    .where(
      and(
        opts.includePendingFor ? bookableEvent(opts.includePendingFor) : publicEvent(),
        gte(s.events.endsOn, from),
        opts.kind ? eq(s.events.kind, opts.kind) : sql`true`,
      ),
    )
    .orderBy(asc(s.events.startsOn))
    .limit(opts.limit ?? 1000);
  const [{ n: total }] = await db.select({ n: count() }).from(s.freelancers).where(eq(s.freelancers.status, "valide"));
  const busy = await db
    .select({ freelancerId: s.assignments.freelancerId, days: s.bookings.days })
    .from(s.assignments)
    .innerJoin(s.bookings, eq(s.bookings.id, s.assignments.bookingId))
    .where(and(inArray(s.assignments.status, ["proposee", "acceptee"]), sql`${s.bookings.status} <> 'annulee'`));
  return rows.map((e) => {
    const days = listDays(e.startsOn, e.endsOn);
    const engaged = new Set(busy.filter((b) => daysOverlap(b.days, days)).map((b) => b.freelancerId));
    return {
      id: e.id,
      slug: e.slug,
      name: e.name,
      kind: e.kind,
      city: e.city,
      venue: e.venue,
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      setupOn: e.setupOn,
      sector: e.sector,
      specialty: e.specialty,
      siteUrl: e.siteUrl,
      color: e.color,
      // logo officiel affiché s'il respecte LOGO_RULES (avec ou sans accord écrit, mention de non-affiliation sous les
      // listes) ; sinon le nom du salon sur sa couleur
      logoUrl: logoFits({ width: e.logoWidth, height: e.logoHeight, vector: e.logoPath?.endsWith(".svg") }) ? fileUrl(e.logoPath) : null,
      available: Math.max(0, total - engaged.size),
      pending: e.reviewStatus === "en_attente",
    };
  });
}

export async function platformStats(db: Db) {
  const [f] = await db
    .select({ n: count(), rating: avg(s.freelancers.ratingX10) })
    .from(s.freelancers)
    .where(eq(s.freelancers.status, "valide"));
  const [r] = await db.select({ rating: avg(s.reviews.rating), n: count() }).from(s.reviews);
  const [v] = await db.select({ verified: max(s.events.verifiedOn) }).from(s.events).where(publicEvent());
  return {
    freelancers: f.n,
    ratingX10: r.n > 0 ? Math.round(Number(r.rating) * 10) : Math.round(Number(f.rating ?? 0)),
    verifiedOn: v.verified,
  };
}

/** Logo d'une entreprise cliente, affiché comme référence sur un profil public (accord écrit, mission terminée). */
export type ClientLogo = { name: string; logoUrl: string };

export type FeaturedFreelancer = {
  id: string;
  firstName: string;
  /** Initiale du nom : le nom complet ne quitte jamais le serveur */
  lastInitial: string;
  city: string;
  /** autres villes où le commercial peut travailler (2 au maximum) */
  otherCities: string[];
  /** entreprises de ses missions terminées qui ont accepté d'apparaître comme référence */
  clients: ClientLogo[];
  role: RoleKey | null;
  specialties: string[];
  languages: string[];
  ratingX10: number;
  ratingsCount: number;
  missionsCount: number;
  avatarColor: string;
  /** photo de profil (publique), sinon null */
  photoUrl: string | null;
};

/** Réservations dont la mission est terminée : heures validées, ou payée. */
const DONE_BOOKING = ["validee", "payee"] as const;

/**
 * Logos de référence par commercial : entreprises chez qui il a terminé une mission (affectation acceptée,
 * réservation validée ou payée) et dont l'équipe a enregistré le logo avec l'accord écrit de l'entreprise.
 * Les logos hors format (LOGO_RULES) ne sont pas montrés.
 */
export async function clientLogos(db: Db, freelancerIds: string[], perFreelancer = 6): Promise<Map<string, ClientLogo[]>> {
  const out = new Map<string, ClientLogo[]>();
  if (freelancerIds.length === 0) return out;
  const rows = await db
    .selectDistinct({
      freelancerId: s.assignments.freelancerId,
      companyId: s.companies.id,
      name: s.companies.name,
      logoPath: s.companies.logoPath,
      logoWidth: s.companies.logoWidth,
      logoHeight: s.companies.logoHeight,
    })
    .from(s.assignments)
    .innerJoin(s.bookings, eq(s.bookings.id, s.assignments.bookingId))
    .innerJoin(s.companies, eq(s.companies.id, s.bookings.companyId))
    .where(
      and(
        inArray(s.assignments.freelancerId, freelancerIds),
        eq(s.assignments.status, "acceptee"),
        inArray(s.bookings.status, [...DONE_BOOKING]),
        isNotNull(s.companies.logoPath),
        isNotNull(s.companies.logoReferenceAt),
      ),
    )
    .orderBy(asc(s.companies.name));
  for (const r of rows) {
    if (!logoFits({ width: r.logoWidth, height: r.logoHeight, vector: r.logoPath?.endsWith(".svg") })) continue;
    const list = out.get(r.freelancerId) ?? [];
    if (list.length < perFreelancer) list.push({ name: r.name, logoUrl: fileUrl(r.logoPath)! });
    out.set(r.freelancerId, list);
  }
  return out;
}

/**
 * Profils mis à l'honneur (accueil « Nos meilleurs profils », page publique /profils) : choisis dans l'admin,
 * toujours validés et actifs, et dont le commercial a donné son accord dans « Mon profil ». Pages publiques :
 * seuls le prénom et l'initiale du nom sont renvoyés, jamais le téléphone ni l'adresse e-mail.
 */
export async function featuredFreelancers(db: Db, opts: { limit?: number } = {}): Promise<FeaturedFreelancer[]> {
  const rows = await db
    .select({
      id: s.freelancers.id,
      firstName: s.profiles.firstName,
      lastName: s.profiles.lastName,
      city: s.freelancers.city,
      otherCities: s.freelancers.otherCities,
      roles: s.freelancers.roles,
      specialties: s.freelancers.specialties,
      languages: s.freelancers.languages,
      ratingX10: s.freelancers.ratingX10,
      ratingsCount: s.freelancers.ratingsCount,
      missionsCount: s.freelancers.missionsCount,
      avatarColor: s.freelancers.avatarColor,
      photoPath: s.freelancers.photoPath,
    })
    .from(s.freelancers)
    .innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId))
    .where(
      and(
        isNotNull(s.freelancers.featuredSince),
        isNotNull(s.freelancers.publicProfileConsentAt),
        eq(s.freelancers.status, "valide"),
        isNull(s.freelancers.blockedReason),
      ),
    )
    .orderBy(desc(s.freelancers.featuredSince))
    .limit(opts.limit ?? 60);
  const logos = await clientLogos(db, rows.map((r) => r.id));
  return rows.map(({ lastName, roles, photoPath, ...rest }) => {
    const main = roles[0];
    return {
      ...rest,
      clients: logos.get(rest.id) ?? [],
      photoUrl: fileUrl(photoPath),
      lastInitial: (Array.from(lastName.trim())[0] ?? "").toUpperCase(),
      role: main && isRoleKey(main) ? main : null,
    };
  });
}
