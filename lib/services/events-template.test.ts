import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db";
import * as s from "@/db/schema";
import { SPECIALTIES } from "@/lib/domain";
import { importEventsCsv } from "./admin";
import { fetchMissingLogos } from "./event-logos";
import { buildEventsTemplate, EVENTS_SHEET, eventsWorkbookToCsv, EventsWorkbookError } from "./events-template";

// Modèle Excel des salons et foires : contenu du classeur, puis aller-retour « classeur rempli → import ».

let db: Db;
let adminId: string;

beforeAll(async () => {
  db = await createPgliteDb(null, true);
  const [admin] = await db.select().from(s.profiles).where(eq(s.profiles.role, "admin"));
  adminId = admin.id;
}, 60_000);

/** Remplit une ligne de la feuille de saisie, comme le ferait un utilisateur dans Excel (la feuille a déjà ses 500 lignes contrôlées). */
function put(ws: ExcelJS.Worksheet, row: number, values: ExcelJS.CellValue[]) {
  values.forEach((v, i) => (ws.getCell(row, i + 1).value = v));
}

async function load(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb;
}

describe("modèle Excel", () => {
  it("contient la feuille de saisie (en-têtes seuls), le mode d'emploi, les exemples et les listes", async () => {
    const wb = await load(await buildEventsTemplate());
    expect(wb.worksheets.map((w) => w.name)).toEqual([EVENTS_SHEET, "Mode d’emploi", "Exemples", "Listes"]);

    const ws = wb.getWorksheet(EVENTS_SHEET)!;
    const headers = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1);
    expect(headers).toEqual(["Nom", "Type", "Ville", "Début", "Fin", "Montage", "Secteur", "Spécialité", "Site", "Lieu", "Logo (URL)", "Vérifié le"]);
    // aucune ligne d'exemple : un fichier renvoyé tel quel n'importe rien
    expect(ws.actualRowCount).toBe(1);
    expect(ws.getCell("A1").note).toBeTruthy();
    expect(wb.getWorksheet("Exemples")!.actualRowCount).toBeGreaterThanOrEqual(4);

    const lists = wb.getWorksheet("Listes")!;
    expect(lists.getColumn(1).values!.slice(2)).toEqual(SPECIALTIES);
  });

  it("limite le type et la spécialité par des listes déroulantes, les dates par un contrôle", async () => {
    const ws = (await load(await buildEventsTemplate())).getWorksheet(EVENTS_SHEET)!;
    expect(ws.getCell("B2").dataValidation).toMatchObject({ type: "list", formulae: ['"salon,foire"'], errorStyle: "stop" });
    expect(ws.getCell("H2").dataValidation).toMatchObject({ type: "list", errorStyle: "warning" });
    expect(ws.getCell("H2").dataValidation.formulae[0]).toBe(`'Listes'!$A$2:$A$${SPECIALTIES.length + 1}`);
    expect(ws.getCell("D2").dataValidation).toMatchObject({ type: "date" });
    expect(ws.getCell("F500").dataValidation).toMatchObject({ type: "date" });
  });
});

describe("classeur rempli → import", () => {
  it("importe des dates Excel, des dates à la française et du texte, et signale les lignes refusées", async () => {
    const wb = await load(await buildEventsTemplate());
    const ws = wb.getWorksheet(EVENTS_SHEET)!;
    // vraie date Excel
    put(ws, 2, ["Salon Test Excel", "salon", "Paris", new Date(Date.UTC(2027, 2, 23)), new Date(Date.UTC(2027, 2, 25)), new Date(Date.UTC(2027, 2, 22)), "Industrie ; fabrication", "Industrie", "https://www.exemple.fr"]);
    // dates saisies en texte, à la française puis en ISO
    put(ws, 3, ["Foire Test Excel", "foire", "Lyon", "02/04/2027", "11/04/2027", "", "Maison et grand public", "Maison & grand public", ""]);
    put(ws, 4, ["Salon Texte ISO", "salon", "Cannes", "2027-06-09", "2027-06-09", "", "Immobilier", "", ""]);
    // ligne vide au milieu, ligne en erreur (fin avant début)
    put(ws, 6, ["Salon Erreur", "salon", "Nice", "2027-05-10", "2027-05-01", "", "Tourisme", "", ""]);

    const csv = await eventsWorkbookToCsv(Buffer.from(await wb.xlsx.writeBuffer()));
    expect(csv.split("\n")[0]).toBe("Nom;Type;Ville;Début;Fin;Montage;Secteur;Spécialité;Site;Lieu;Logo (URL);Vérifié le");
    // le « ; » saisi dans une cellule ne décale pas les colonnes
    expect(csv).toContain("Salon Test Excel;salon;Paris;2027-03-23;2027-03-25;2027-03-22;Industrie fabrication;Industrie;https://www.exemple.fr");
    expect(csv).toContain("Foire Test Excel;foire;Lyon;2027-04-02;2027-04-11;");

    const res = await importEventsCsv(db, adminId, csv);
    expect(res.created).toBe(3);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toMatch(/^Ligne 6 : Dates invalides/); // la ligne 5 est vide : le numéro est celui d'Excel

    const [excel] = await db.select().from(s.events).where(eq(s.events.name, "Salon Test Excel"));
    expect(excel).toMatchObject({ kind: "salon", city: "Paris", startsOn: "2027-03-23", endsOn: "2027-03-25", setupOn: "2027-03-22", specialty: "Industrie", published: true, logoAuthorized: false });
    const [foire] = await db.select().from(s.events).where(eq(s.events.name, "Foire Test Excel"));
    expect(foire).toMatchObject({ kind: "foire", city: "Lyon", startsOn: "2027-04-02", endsOn: "2027-04-11", setupOn: null });
  });

  it("importe le lieu, l'adresse du logo et la date de vérification ; un ré-import ignore les salons existants", async () => {
    const wb = await load(await buildEventsTemplate());
    const ws = wb.getWorksheet(EVENTS_SHEET)!;
    put(ws, 2, [
      "Salon Logo Officiel",
      "salon",
      "Lille",
      "2027-10-05",
      "2027-10-07",
      "",
      "Industrie",
      "Industrie",
      "https://www.salon-logo.example",
      "Lille Grand Palais",
      { text: "logo", hyperlink: "https://www.salon-logo.example/logo.png" },
      "15/11/2026",
    ]);
    put(ws, 3, ["Foire Sans Logo Valide", "foire", "Metz", "2027-09-24", "2027-10-04", "", "Grand public", "", "", "", "http://interne/logo.png", ""]);
    const csv = await eventsWorkbookToCsv(Buffer.from(await wb.xlsx.writeBuffer()));
    const res = await importEventsCsv(db, adminId, csv);
    expect(res.created).toBe(2);
    expect(res.warnings.some((w) => /^Ligne 3 : logo ignoré/.test(w))).toBe(true);
    const [salon] = await db.select().from(s.events).where(eq(s.events.name, "Salon Logo Officiel"));
    expect(salon).toMatchObject({ venue: "Lille Grand Palais", logoSourceUrl: "https://www.salon-logo.example/logo.png", verifiedOn: "2026-11-15" });
    const [foire] = await db.select().from(s.events).where(eq(s.events.name, "Foire Sans Logo Valide"));
    expect([foire.logoSourceUrl, foire.verifiedOn]).toEqual([null, null]);

    const again = await importEventsCsv(db, adminId, csv);
    expect(again.created).toBe(0);
    expect(again.warnings.filter((w) => /déjà au calendrier/.test(w))).toHaveLength(2);
  });

  it("télécharge les logos indiqués, note les erreurs et les réessaie sur demande", async () => {
    const png = (w: number, h: number) => {
      const b = Buffer.alloc(24);
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
      b.writeUInt32BE(13, 8);
      b.write("IHDR", 12, "ascii");
      b.writeUInt32BE(w, 16);
      b.writeUInt32BE(h, 20);
      return b;
    };
    const csv = [
      "Nom;Type;Ville;Début;Fin;Secteur;Logo (URL)",
      "Salon Logo Bon;salon;Nantes;2027-11-02;2027-11-04;Agro;https://bon.example/logo.png",
      "Salon Logo Petit;salon;Nantes;2027-11-09;2027-11-10;Agro;https://petit.example/logo.png",
      "Salon Logo Absent;salon;Nantes;2027-11-16;2027-11-17;Agro;https://absent.example/logo.png",
    ].join("\n");
    const { createdIds } = await importEventsCsv(db, adminId, csv);
    let down = true;
    const fetcher = async (url: string) => {
      if (url.includes("absent") && down) throw new Error("Le site a répondu 404.");
      return { data: url.includes("petit") ? png(100, 40) : png(600, 150), ext: "png" as const };
    };
    const first = await fetchMissingLogos(db, { ids: createdIds, fetcher });
    expect(first.fetched).toBe(2);
    expect(first.problems.map((p) => p.name).sort()).toEqual(["Salon Logo Absent", "Salon Logo Petit"]);
    const [absent] = await db.select().from(s.events).where(eq(s.events.name, "Salon Logo Absent"));
    expect(absent.logoFetchError).toBe("Le site a répondu 404.");
    // sans demande explicite, une erreur n'est pas retentée
    expect((await fetchMissingLogos(db, { ids: createdIds, fetcher })).fetched).toBe(0);
    down = false;
    const retry = await fetchMissingLogos(db, { ids: createdIds, fetcher, retryErrors: true });
    expect(retry.fetched).toBe(1);
    const [fixed] = await db.select().from(s.events).where(eq(s.events.name, "Salon Logo Absent"));
    expect([fixed.logoFetchError, fixed.logoWidth]).toEqual([null, 600]);
  });

  it("refuse un fichier qui n'est pas un classeur, et un modèle laissé vide", async () => {
    await expect(eventsWorkbookToCsv(Buffer.from("ceci n'est pas un classeur"))).rejects.toBeInstanceOf(EventsWorkbookError);
    const csv = await eventsWorkbookToCsv(await buildEventsTemplate());
    await expect(importEventsCsv(db, adminId, csv)).rejects.toThrow(/au moins un salon/);
  });
});
