import { and, count, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import * as s from "@/db/schema";
import { logoProblem } from "@/lib/logo";
import { fetchRemoteImage, type RemoteImage } from "@/lib/remote-image";
import { storeEventLogo } from "./admin";

/**
 * Récupération des logos officiels indiqués dans la colonne « Logo (URL) » de l'import : par petits lots, quelques
 * téléchargements en parallèle, dans un budget de temps (une fonction Vercel ne dure pas indéfiniment). Le reste est
 * repris par la tâche planifiée ou par le bouton « Récupérer les logos manquants ». Une erreur est notée sur le
 * salon (visible dans l'admin) et n'est pas retentée sans demande explicite.
 */
export async function fetchMissingLogos(
  db: Db,
  opts: { ids?: string[]; limit?: number; concurrency?: number; budgetMs?: number; retryErrors?: boolean; fetcher?: (url: string) => Promise<RemoteImage> } = {},
) {
  const limit = opts.limit ?? 25;
  const concurrency = opts.concurrency ?? 4;
  const budget = opts.budgetMs ?? 40_000;
  const fetcher = opts.fetcher ?? ((url: string) => fetchRemoteImage(url));
  const problems: { name: string; message: string }[] = [];
  let fetched = 0;
  if (opts.ids && opts.ids.length === 0) return { fetched, problems, remaining: await remaining(db) };

  const conds = [isNotNull(s.events.logoSourceUrl), isNull(s.events.logoPath)];
  if (!opts.retryErrors) conds.push(isNull(s.events.logoFetchError));
  if (opts.ids) conds.push(inArray(s.events.id, opts.ids));
  const todo = await db
    .select({ id: s.events.id, name: s.events.name, url: s.events.logoSourceUrl })
    .from(s.events)
    .where(and(...conds))
    .limit(limit);

  const start = Date.now();
  let next = 0;
  const worker = async () => {
    while (next < todo.length && Date.now() - start < budget) {
      const e = todo[next++];
      try {
        const { data, ext } = await fetcher(e.url!);
        const size = await storeEventLogo(db, e.id, data, ext);
        fetched++;
        const problem = logoProblem(size);
        if (problem) problems.push({ name: e.name, message: `logo récupéré, mais ${problem} : le nom du salon s’affiche à la place` });
      } catch (err) {
        const message = err instanceof Error ? err.message : "erreur inconnue";
        await db.update(s.events).set({ logoFetchError: message.slice(0, 300) }).where(eq(s.events.id, e.id));
        problems.push({ name: e.name, message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  return { fetched, problems, remaining: await remaining(db) };
}

/** Logos encore à récupérer (adresse connue, pas de fichier, pas d'erreur notée). */
async function remaining(db: Db) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(s.events)
    .where(and(isNotNull(s.events.logoSourceUrl), isNull(s.events.logoPath), isNull(s.events.logoFetchError)));
  return n;
}
