/**
 * Applique les migrations Drizzle (`npm run db:migrate`, lancé aussi à la construction sur Vercel).
 * Remplace `drizzle-kit migrate`, qui masque le message d'erreur : ici la cause s'affiche dans le journal de
 * construction (code et message, jamais l'adresse de connexion ni le mot de passe).
 * Même ordre de préférence que drizzle.config.ts : connexion en mode session, à défaut celle de l'application.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url =
  process.env.DATABASE_URL_DIRECT || process.env.POSTGRES_URL_NON_POOLING || process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

if (!url) {
  console.error("Migrations : aucune adresse de base de données (DATABASE_URL_DIRECT ou DATABASE_URL).");
  process.exit(1);
}

let host = "?";
try {
  host = `${new URL(url).hostname}:${new URL(url).port || 5432}`;
} catch {
  console.error("Migrations : l'adresse de la base de données n'est pas une URL valide.");
  process.exit(1);
}

const sql = postgres(url, { max: 1, connect_timeout: 20, onnotice: () => {} });
try {
  console.log(`Migrations : connexion à ${host}…`);
  await migrate(drizzle(sql), { migrationsFolder: "./db/migrations" });
  console.log("Migrations : à jour.");
} catch (err) {
  const e = /** @type {any} */ (err);
  const cause = e?.cause ?? e;
  console.error(`Migrations : échec (${host}).`, cause?.code ?? "", String(cause?.message ?? cause).replaceAll(url, "[url]"));
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
