import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db";
import * as s from "@/db/schema";
import { clientLogos, featuredFreelancers } from "@/lib/queries";
import { setPublicProfileConsent } from "./accounts";
import { AdminError, removeCompanyLogo, setCompanyLogo, setFeaturedFreelancer } from "./admin";
import { deleteAccount } from "./privacy";

// Profils mis à l'honneur (accueil « Nos meilleurs profils », page /profils) : choisis par l'admin, publiés seulement
// avec l'accord de l'indépendant, sans jamais le nom complet ; logos des entreprises de ses missions terminées.

let db: Db;
let adminId: string;

const png = (w: number, h: number) => {
  const b = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};
const onDisk = (key: string) => existsSync(path.join(process.cwd(), ".data", "uploads", ...key.split("/")));

beforeAll(async () => {
  db = await createPgliteDb(null, true);
  const [admin] = await db.select().from(s.profiles).where(eq(s.profiles.role, "admin"));
  adminId = admin.id;
}, 60_000);

async function freelancer(first: string, last: string) {
  const [row] = await db
    .select({ id: s.freelancers.id, userId: s.freelancers.userId })
    .from(s.freelancers)
    .innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId))
    .where(eq(s.profiles.email, `${first}.${last}@standby.test`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()));
  return row;
}

const names = async () => (await featuredFreelancers(db)).map((p) => p.firstName);

describe("profils mis à l'honneur", () => {
  it("montre les profils de démonstration, les plus récents d'abord, avec l'initiale du nom seulement", async () => {
    const list = await featuredFreelancers(db);
    expect(list.map((p) => p.firstName)).toEqual(["Karim", "Sarah"]);
    expect(list[0]).toMatchObject({ lastInitial: "B", city: "Paris", role: "commercial", missionsCount: 87, ratingX10: 49, clients: [] });
    expect(JSON.stringify(list)).not.toMatch(/Benali|Benhamou|@standby\.test|\+33/);
  });

  it("n'affiche un profil qu'avec l'accord de l'indépendant, retirable à tout moment", async () => {
    const hugo = await freelancer("Hugo", "Perrin");
    const chloe = await freelancer("Chloé", "Vidal");
    // Chloé n'a pas donné son accord : mise à l'honneur, mais pas publiée
    await setFeaturedFreelancer(db, adminId, chloe.id, true);
    expect(await names()).not.toContain("Chloé");
    const [notice] = await db.select().from(s.notifications).where(eq(s.notifications.userId, chloe.userId)).orderBy(desc(s.notifications.createdAt)).limit(1);
    expect(notice).toMatchObject({ title: "Vous êtes notre top indépendant·e", link: "/commercial/profil#profil-public" });
    expect(notice.body).toContain("Profil public");
    await setPublicProfileConsent(db, chloe.id, true);
    expect((await names())[0]).toBe("Chloé");

    // Hugo a donné son accord mais n'est pas à l'honneur : rien
    expect(await names()).not.toContain("Hugo");
    await setFeaturedFreelancer(db, adminId, hugo.id, true);
    // plusieurs profils à la fois : personne n'est remplacé
    expect(await names()).toEqual(["Hugo", "Chloé", "Karim", "Sarah"]);
    const [log] = await db.select().from(s.auditLog).where(and(eq(s.auditLog.action, "freelancer.featured"), eq(s.auditLog.entityId, hugo.id)));
    expect(log).toMatchObject({ actorId: adminId });

    await setPublicProfileConsent(db, chloe.id, false);
    expect(await names()).not.toContain("Chloé");
    const consentLogs = await db.select().from(s.auditLog).where(eq(s.auditLog.entityId, chloe.id));
    expect(consentLogs.map((l) => l.action)).toEqual(expect.arrayContaining(["freelancer.public_consent", "freelancer.public_consent_withdrawn"]));
    expect(await featuredFreelancers(db, { limit: 2 })).toHaveLength(2);
  });

  it("disparaît si le profil est suspendu ou retiré du matching, et refuse un profil non validé", async () => {
    const sarah = await freelancer("Sarah", "Benhamou");
    await db.update(s.freelancers).set({ status: "refuse" }).where(eq(s.freelancers.id, sarah.id));
    expect(await names()).not.toContain("Sarah");
    await db.update(s.freelancers).set({ status: "valide", blockedReason: "Attestation URSSAF expirée" }).where(eq(s.freelancers.id, sarah.id));
    expect(await names()).not.toContain("Sarah");
    await db.update(s.freelancers).set({ blockedReason: null }).where(eq(s.freelancers.id, sarah.id));
    expect(await names()).toContain("Sarah");

    const hugo = await freelancer("Hugo", "Perrin");
    await setFeaturedFreelancer(db, adminId, hugo.id, false);
    expect(await names()).not.toContain("Hugo");
    await db.update(s.freelancers).set({ status: "en_revue" }).where(eq(s.freelancers.id, hugo.id));
    await expect(setFeaturedFreelancer(db, adminId, hugo.id, true)).rejects.toBeInstanceOf(AdminError);
    await expect(setFeaturedFreelancer(db, adminId, "00000000-0000-0000-0000-000000000000", true)).rejects.toBeInstanceOf(AdminError);
  });

  it("donne les autres villes du profil", async () => {
    const karim = await freelancer("Karim", "Benali");
    await db.update(s.freelancers).set({ otherCities: ["Rennes", "Lyon"] }).where(eq(s.freelancers.id, karim.id));
    const [k] = (await featuredFreelancers(db)).filter((p) => p.firstName === "Karim");
    expect(k).toMatchObject({ city: "Paris", otherCities: ["Rennes", "Lyon"] });
  });
});

describe("logos des entreprises clientes", () => {
  it("montre le logo seulement après une mission terminée et avec l'accord écrit de l'entreprise", async () => {
    const karim = await freelancer("Karim", "Benali");
    const [mission] = await db
      .select({ bookingId: s.assignments.bookingId, companyId: s.bookings.companyId })
      .from(s.assignments)
      .innerJoin(s.bookings, eq(s.bookings.id, s.assignments.bookingId))
      .where(and(eq(s.assignments.freelancerId, karim.id), eq(s.assignments.status, "acceptee")))
      .limit(1);
    expect(mission).toBeDefined();
    const [company] = await db.select().from(s.companies).where(eq(s.companies.id, mission.companyId));

    // sans logo : rien, et l'accord seul est refusé
    await expect(setCompanyLogo(db, adminId, company.id, { reference: true })).rejects.toThrow("Ajoutez d’abord le logo de l’entreprise.");
    // logo sans accord : enregistré, pas affiché
    await setCompanyLogo(db, adminId, company.id, { logo: { data: png(480, 120) }, reference: false });
    const [withLogo] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    expect(withLogo).toMatchObject({ logoWidth: 480, logoHeight: 120, logoReferenceAt: null });
    expect(withLogo.logoPath).toMatch(new RegExp(`^public/companies/${company.id}-\\d+\\.png$`));
    expect(onDisk(withLogo.logoPath!)).toBe(true);
    expect((await clientLogos(db, [karim.id])).get(karim.id)).toBeUndefined();

    // accord donné, mais mission pas encore terminée : rien
    await setCompanyLogo(db, adminId, company.id, { reference: true });
    const [agreed] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    expect(agreed.logoReferenceAt).toBeInstanceOf(Date);
    await db.update(s.bookings).set({ status: "confirmee" }).where(eq(s.bookings.id, mission.bookingId));
    expect((await clientLogos(db, [karim.id])).get(karim.id)).toBeUndefined();

    // heures validées : le logo apparaît sur le profil public
    await db.update(s.bookings).set({ status: "validee" }).where(eq(s.bookings.id, mission.bookingId));
    expect((await clientLogos(db, [karim.id])).get(karim.id)).toEqual([{ name: company.name, logoUrl: `/api/fichiers/${agreed.logoPath}` }]);
    const [k] = (await featuredFreelancers(db)).filter((p) => p.firstName === "Karim");
    expect(k.clients).toEqual([{ name: company.name, logoUrl: `/api/fichiers/${agreed.logoPath}` }]);

    // nouveau logo : l'ancien fichier est supprimé, la date de l'accord est gardée
    await setCompanyLogo(db, adminId, company.id, { logo: { data: png(600, 200) }, reference: true });
    const [replaced] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    expect(replaced.logoReferenceAt).toEqual(agreed.logoReferenceAt);
    expect(onDisk(agreed.logoPath!)).toBe(false);

    // logo hors format (trop petit) : enregistré mais pas affiché
    await setCompanyLogo(db, adminId, company.id, { logo: { data: png(120, 40) }, reference: true });
    expect((await clientLogos(db, [karim.id])).get(karim.id)).toBeUndefined();

    // retrait : logo et accord effacés, fichier supprimé
    const [small] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    await removeCompanyLogo(db, adminId, company.id);
    const [removed] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    expect(removed).toMatchObject({ logoPath: null, logoWidth: null, logoHeight: null, logoReferenceAt: null });
    expect(onDisk(small.logoPath!)).toBe(false);
    const logs = await db.select().from(s.auditLog).where(and(eq(s.auditLog.entityId, company.id), isNotNull(s.auditLog.actorId)));
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(["company.logo", "company.logo_remove"]));
  });

  it("refuse un fichier qui n'est pas une image, un SVG avec du code ou un logo trop lourd", async () => {
    const [company] = await db.select().from(s.companies).limit(1);
    await expect(setCompanyLogo(db, adminId, company.id, { logo: { data: Buffer.from("pas une image") }, reference: false })).rejects.toThrow("Logo illisible");
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100"><script>alert(1)</script></svg>');
    await expect(setCompanyLogo(db, adminId, company.id, { logo: { data: svg }, reference: false })).rejects.toThrow("SVG refusé");
    const big = Buffer.concat([png(800, 200), Buffer.alloc(2 * 1024 * 1024)]);
    await expect(setCompanyLogo(db, adminId, company.id, { logo: { data: big }, reference: false })).rejects.toThrow("Logo trop lourd");
    await expect(setCompanyLogo(db, adminId, "00000000-0000-0000-0000-000000000000", { reference: false })).rejects.toThrow("Entreprise introuvable.");
  });

  it("efface le logo et l'accord à la suppression du compte entreprise, et l'accord du commercial à la sienne", async () => {
    // comptes sans réservation ni paiement : rien n'empêche leur suppression
    const [owner] = await db.insert(s.profiles).values({ id: randomUUID(), email: "logo.supprime@exemple.test", role: "exposant" }).returning();
    const [company] = await db.insert(s.companies).values({ ownerId: owner.id, name: "Société Éphémère", siret: "83452190700024" }).returning();
    await setCompanyLogo(db, adminId, company.id, { logo: { data: png(480, 120) }, reference: true });
    const [before] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    await deleteAccount(db, owner.id);
    const [after] = await db.select().from(s.companies).where(eq(s.companies.id, company.id));
    expect(after).toMatchObject({ logoPath: null, logoWidth: null, logoHeight: null, logoReferenceAt: null });
    expect(onDisk(before.logoPath!)).toBe(false);

    const [user] = await db.insert(s.profiles).values({ id: randomUUID(), email: "profil.public@exemple.test", role: "commercial" }).returning();
    const [f] = await db.insert(s.freelancers).values({ userId: user.id, city: "Nantes", status: "valide", featuredSince: new Date(), publicProfileConsentAt: new Date() }).returning();
    await deleteAccount(db, user.id);
    const [gone] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(gone).toMatchObject({ featuredSince: null, publicProfileConsentAt: null });
  });
});
