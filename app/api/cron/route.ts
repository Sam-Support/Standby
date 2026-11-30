import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { checkCompliance } from "@/lib/services/compliance";
import { purgeExpiredData } from "@/lib/services/privacy";
import { runPayouts } from "@/lib/services/billing";
import { advanceBookings } from "@/lib/services/booking";
import { autoValidateHours } from "@/lib/services/hours";
import { sendReminders } from "@/lib/services/reminders";
import { sendSignupReminders } from "@/lib/services/signup-reminders";
import { fetchMissingLogos } from "@/lib/services/event-logos";

/**
 * Tâches planifiées, appelées toutes les 15 min par le Schedule Vercel (vercel.json) avec
 * « Authorization: Bearer CRON_SECRET » :
 * statuts (début/fin d'événement, expiration à 48 h), rappels J-7 et J-2, validation automatique J+3,
 * virements dus, purge des données arrivées à échéance, relances des inscriptions arrêtées en route (J+1, J+3, J+7),
 * logos officiels des salons importés.
 */
export const maxDuration = 300;

async function run(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response("Non autorisé", { status: 401 });
  }
  const db = await getDb();
  const statuses = await advanceBookings(db);
  const reminders = await sendReminders(db);
  const validated = await autoValidateHours(db);
  const payouts = await runPayouts(db);
  const purged = await purgeExpiredData(db);
  const compliance = await checkCompliance(db);
  const signups = await sendSignupReminders(db);
  // logos officiels des salons importés, par petits lots
  const logos = await fetchMissingLogos(db, { limit: 20, budgetMs: 60_000 });
  return Response.json({ statuses, reminders, validated, payouts, purged, compliance, signups, logos: { fetched: logos.fetched, remaining: logos.remaining } });
}

// GET pour le Schedule Vercel, POST pour un déclencheur externe ou une relance manuelle
export const GET = run;
export const POST = run;
