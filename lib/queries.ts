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

export type FeaturedFreelancer = {
  firstName: string;
  /** Initiale du nom : le nom complet ne quitte jamais le serveur */
  lastInitial: string;
  city: string;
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

/**
 * « Notre top commercial » de la page d'accueil : le profil choisi dans l'admin, s'il est toujours validé et
 * actif. Page publique : seuls le prénom et l'initiale du nom sont renvoyés.
 */
export async function featuredFreelancer(db: Db): Promise<FeaturedFreelancer | null> {
  const [row] = await db
    .select({
      firstName: s.profiles.firstName,
      lastName: s.profiles.lastName,
      city: s.freelancers.city,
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
    .where(and(isNotNull(s.freelancers.featuredSince), eq(s.freelancers.status, "valide"), isNull(s.freelancers.blockedReason)))
    .orderBy(desc(s.freelancers.featuredSince))
    .limit(1);
  if (!row) return null;
  const { lastName, roles, photoPath, ...rest } = row;
  const main = roles[0];
  return { ...rest, photoUrl: fileUrl(photoPath), lastInitial: (Array.from(lastName.trim())[0] ?? "").toUpperCase(), role: main && isRoleKey(main) ? main : null };
}
