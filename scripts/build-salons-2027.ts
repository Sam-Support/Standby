/**
 * Fichier Excel des salons et foires 2027, à relire avant l'import en production.
 *
 * Remplit le modèle d'import du site (`buildEventsTemplate`) avec `scripts/data/salons-2027.json` : une ligne par
 * événement, plus deux colonnes que l'import ignore, « Source » (page officielle où les dates ont été lues) et
 * « Remarque » (dates à revérifier, logo refusé…).
 *
 *   npx tsx scripts/build-salons-2027.ts           # écrit scripts/data/salons-2027.xlsx
 *   npx tsx scripts/build-salons-2027.ts --check   # et l'importe dans une base locale jetable, logos compris
 *
 * Les salons déjà au calendrier de production sous un autre nom (champ `online` : nom affiché en ligne, relevé du
 * 1er décembre 2026) vont dans la feuille « Déjà en ligne », que l'import ne lit pas : l'import n'écarte que les noms
 * identiques, ils seraient sinon en double. Refaire ce relevé si des salons ont été ajoutés en ligne depuis.
 *
 * Import en production : /admin/salons → « Importer un fichier », avec ce fichier relu (les salons déjà présents
 * sont ignorés ; les logos sont téléchargés après l'import, puis par la tâche planifiée).
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { createPgliteDb } from "../db";
import * as s from "../db/schema";
import { SPECIALTIES } from "../lib/domain";
import { imageSize, logoFits } from "../lib/logo";
import { fetchRemoteImage } from "../lib/remote-image";
import { importEventsCsv, slugify } from "../lib/services/admin";
import { buildEventsTemplate, EVENTS_SHEET, eventsWorkbookToCsv } from "../lib/services/events-template";

type Salon = {
  name: string;
  kind: "salon" | "foire";
  city: string;
  venue: string | null;
  start: string;
  end: string;
  sector: string;
  specialty: string | null;
  site: string | null;
  logoUrl: string | null;
  source: string;
  checkedOn: string | null;
  note?: string;
  logoNote?: string;
  /** déjà au calendrier de production, sous ce nom */
  online?: string;
};

const ONLINE_SHEET = "Déjà en ligne";

const DIR = path.join(__dirname, "data");
const SOURCE = path.join(DIR, "salons-2027.json");
const OUT = path.join(DIR, "salons-2027.xlsx");
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const date = (v: string | null) => (v ? new Date(`${v}T00:00:00Z`) : null);

function check(list: Salon[]) {
  const problems: string[] = [];
  const slugs = new Map<string, string>();
  for (const e of list) {
    const slug = slugify(`${e.name}-${e.start.slice(0, 4)}`);
    if (slugs.has(slug)) problems.push(`${e.name} : même adresse que « ${slugs.get(slug)} »`);
    slugs.set(slug, e.name);
    if (!ISO.test(e.start) || !ISO.test(e.end) || e.end < e.start) problems.push(`${e.name} : dates invalides`);
    if (e.kind !== "salon" && e.kind !== "foire") problems.push(`${e.name} : type ${e.kind}`);
    if (e.specialty && !(SPECIALTIES as readonly string[]).includes(e.specialty)) problems.push(`${e.name} : spécialité ${e.specialty}`);
    if (!/^https:\/\//.test(e.source)) problems.push(`${e.name} : source manquante`);
    if (/[;\r\n]/.test(Object.values(e).join(" "))) problems.push(`${e.name} : « ; » ou retour à la ligne`);
  }
  if (problems.length) throw new Error(`Fichier des salons invalide :\n- ${problems.join("\n- ")}`);
}

async function build(all: Salon[]) {
  const list = all.filter((e) => !e.online);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await buildEventsTemplate()) as unknown as ArrayBuffer);
  const ws = wb.getWorksheet(EVENTS_SHEET)!;
  // colonnes de relecture, ignorées par l'import (en-têtes inconnus)
  const extra = [
    { header: "Source", width: 48 },
    { header: "Remarque", width: 46 },
  ];
  extra.forEach((c, i) => {
    const cell = ws.getRow(1).getCell(13 + i);
    cell.value = c.header;
    cell.font = { bold: true, italic: true, color: { argb: "FF6B7280" }, size: 12 };
    cell.note = "Pour la relecture seulement : l’import ignore cette colonne.";
    ws.getColumn(13 + i).width = c.width;
  });
  list.forEach((e, i) => {
    const row = ws.getRow(2 + i);
    const remark = [e.note, e.logoNote, e.checkedOn ? "" : "dates à revérifier"].filter(Boolean).join(" ; ");
    const values: ExcelJS.CellValue[] = [
      e.name,
      e.kind,
      e.city,
      date(e.start),
      date(e.end),
      null,
      e.sector,
      e.specialty,
      e.site ? { text: e.site, hyperlink: e.site } : null,
      e.venue,
      e.logoUrl ? { text: e.logoUrl, hyperlink: e.logoUrl } : null,
      date(e.checkedOn),
      { text: e.source, hyperlink: e.source },
      remark || null,
    ];
    values.forEach((v, c) => (row.getCell(c + 1).value = v));
    if (remark) row.getCell(14).font = { color: { argb: "FFB45309" } };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1 + list.length, column: 14 } };

  // salons déjà au calendrier : pour la relecture seulement (l'import ne lit que la feuille de saisie)
  const online = all.filter((e) => e.online);
  const sheet = wb.addWorksheet(ONLINE_SHEET, { views: [{ state: "frozen", ySplit: 2 }] });
  sheet.columns = [
    { header: "Nom dans ce fichier", width: 44 },
    { header: "Nom en ligne", width: 36 },
    { header: "Ville", width: 16 },
    { header: "Début", width: 12, style: { numFmt: "yyyy-mm-dd" } },
    { header: "Fin", width: 12, style: { numFmt: "yyyy-mm-dd" } },
    { header: "Logo (URL)", width: 40 },
    { header: "Source", width: 48 },
  ];
  sheet.spliceRows(1, 0, [`Déjà au calendrier du site (relevé du 1er décembre 2026) : non importés. ${online.length} salons.`]);
  sheet.getRow(1).font = { bold: true, color: { argb: "FFB45309" } };
  sheet.getRow(2).font = { bold: true };
  online.forEach((e, i) => {
    const row = sheet.getRow(3 + i);
    [
      e.name,
      e.online!,
      e.city,
      date(e.start),
      date(e.end),
      e.logoUrl ? { text: e.logoUrl, hyperlink: e.logoUrl } : null,
      { text: e.source, hyperlink: e.source },
    ].forEach((v, c) => (row.getCell(c + 1).value = v));
  });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Essai à blanc : le fichier passe par le même chemin que « Importer un fichier » de /admin/salons. */
async function dryRun(buffer: Buffer, all: Salon[]) {
  const list = all.filter((e) => !e.online);
  const db = await createPgliteDb(null, false);
  const [admin] = await db
    .insert(s.profiles)
    .values({ id: randomUUID(), email: "essai-import@exemple.invalid", firstName: "Essai", lastName: "Import", role: "admin" })
    .returning();
  const csv = await eventsWorkbookToCsv(buffer);
  const result = await importEventsCsv(db, admin.id, csv);
  const rows = await db.select().from(s.events);
  const published = rows.filter((r) => r.published && r.reviewStatus === "valide").length;
  const verified = rows.filter((r) => r.verifiedOn).length;
  console.log(`Import : ${result.created} créés, ${result.errors.length} erreurs, ${result.warnings.length} avertissements ; ${published} publiés, ${verified} avec date de vérification.`);
  for (const m of [...result.errors, ...result.warnings]) console.log(`  ${m}`);
  const sample = await db.select().from(s.events).where(eq(s.events.name, list[0].name));
  console.log(`Exemple relu en base : ${JSON.stringify({ name: sample[0]?.name, startsOn: sample[0]?.startsOn, endsOn: sample[0]?.endsOn, venue: sample[0]?.venue, logoSourceUrl: sample[0]?.logoSourceUrl })}`);
  // réimport du même fichier : rien de neuf
  const again = await importEventsCsv(db, admin.id, csv);
  console.log(`Réimport : ${again.created} créés, ${again.warnings.length} ignorés (déjà au calendrier).`);

  // logos : même téléchargement contrôlé et même règle de format que le site, sans rien enregistrer
  const urls = [...new Set(list.flatMap((e) => (e.logoUrl ? [e.logoUrl] : [])))];
  const bad: string[] = [];
  await Promise.all(
    urls.map(async (u) => {
      try {
        const img = await fetchRemoteImage(u);
        if (!logoFits(imageSize(img.data, img.ext))) bad.push(`${u} : hors format`);
      } catch (e) {
        bad.push(`${u} : ${e instanceof Error ? e.message : "erreur"}`);
      }
    }),
  );
  console.log(`Logos : ${urls.length - bad.length}/${urls.length} adresses téléchargées et au format.`);
  for (const b of bad) console.log(`  ${b}`);
  return result.errors.length === 0 && result.created === list.length && bad.length === 0;
}

async function main() {
  const list: Salon[] = JSON.parse(fs.readFileSync(SOURCE, "utf8"));
  check(list);
  const buffer = await build(list);
  fs.writeFileSync(OUT, buffer);
  const fresh = list.filter((e) => !e.online);
  const foires = fresh.filter((e) => e.kind === "foire").length;
  console.log(
    `${path.relative(process.cwd(), OUT)} : ${fresh.length} événements à importer (${fresh.length - foires} salons, ${foires} foires), ` +
      `${new Set(fresh.map((e) => e.city)).size} villes, ${fresh.filter((e) => e.logoUrl).length} logos, ` +
      `${fresh.filter((e) => !e.checkedOn).length} dates à revérifier ; ${list.length - fresh.length} déjà en ligne (feuille « ${ONLINE_SHEET} »).`,
  );
  if (process.argv.includes("--check") && !(await dryRun(buffer, list))) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
