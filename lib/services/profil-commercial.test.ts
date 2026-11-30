import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db";
import * as s from "@/db/schema";
import { checkPhoto, freelancerIdentity, freelancerProfile, removeFreelancerPhoto, setFreelancerPhoto } from "./accounts";
import { deleteAccount } from "./privacy";

// Profil des indépendants : photo, autres villes, spécialités « Autre », « Je viens de la part de… »

const png = (w: number, h: number, extra = 0) => {
  const b = Buffer.alloc(24 + extra);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return b;
};

const onDisk = (key: string) => existsSync(path.join(process.cwd(), ".data", "uploads", ...key.split("/")));

let db: Db;

async function newFreelancer(city = "Paris") {
  const userId = randomUUID();
  await db.insert(s.profiles).values({ id: userId, email: `${userId}@exemple.fr`, role: "commercial", firstName: "Lina", lastName: "Martin", emailVerifiedAt: new Date() });
  const id = await freelancerIdentity(db, userId, { firstName: "Lina", lastName: "Martin", phone: "", city, bio: "", linkedin: "linkedin.com/in/lina" });
  const [f] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, id));
  return f;
}

beforeAll(async () => {
  db = await createPgliteDb(null, true);
});

describe("photo de profil", () => {
  it("accepte une photo à peu près carrée et refuse le reste", () => {
    expect(checkPhoto({ data: png(300, 300), name: "moi.png" })).toEqual({ ext: "png" });
    expect(checkPhoto({ data: png(400, 500), name: "moi.png" })).toEqual({ ext: "png" });
    expect(() => checkPhoto({ data: Buffer.from("<svg/>"), name: "moi.svg" })).toThrow(/JPG, PNG ou WebP/);
    expect(() => checkPhoto({ data: png(100, 100), name: "moi.png" })).toThrow(/trop petite/);
    expect(() => checkPhoto({ data: png(900, 300), name: "moi.png" })).toThrow(/carrée/);
    expect(() => checkPhoto({ data: png(300, 300, 5 * 1024 * 1024), name: "moi.png" })).toThrow(/5 Mo/);
    expect(() => checkPhoto({ data: Buffer.from("ceci n'est pas une image"), name: "moi.png" })).toThrow(/illisible/);
  });

  it("publie la photo sous un nom imprévisible et supprime l'ancienne", async () => {
    const f = await newFreelancer();
    await setFreelancerPhoto(db, f.id, { data: png(300, 300), name: "un.png" });
    const [a] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(a.photoPath).toMatch(new RegExp(`^public/avatars/${f.id}-[0-9a-f-]{36}\\.png$`));
    expect(onDisk(a.photoPath!)).toBe(true);

    await setFreelancerPhoto(db, f.id, { data: png(320, 320), name: "deux.png" });
    const [b] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(b.photoPath).not.toBe(a.photoPath);
    expect(onDisk(a.photoPath!)).toBe(false);

    await removeFreelancerPhoto(db, f.id);
    const [c] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(c.photoPath).toBeNull();
    expect(onDisk(b.photoPath!)).toBe(false);
  });
});

describe("villes, spécialités et parrainage", () => {
  it("garde deux autres villes au plus, sans doublon ni la ville principale", async () => {
    const f = await newFreelancer("Lyon");
    const base = { firstName: "Lina", lastName: "Martin", phone: "", city: "Lyon", bio: "" };
    await freelancerIdentity(db, f.userId, { ...base, otherCities: [" Saint-Étienne ", "saint-etienne", "LYON", "", "Grenoble"] });
    const [row] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(row.otherCities).toEqual(["Saint-Étienne", "Grenoble"]);
    await expect(freelancerIdentity(db, f.userId, { ...base, otherCities: ["Annecy", "Grenoble", "Valence"] })).rejects.toThrow(/Deux autres villes/);
    // sans le champ (autres formulaires) : inchangé
    await freelancerIdentity(db, f.userId, base);
    const [kept] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(kept.otherCities).toEqual(["Saint-Étienne", "Grenoble"]);
  });

  it("enregistre « Je viens de la part de… » (120 caractères au plus)", async () => {
    const f = await newFreelancer();
    await freelancerIdentity(db, f.userId, { firstName: "Lina", lastName: "Martin", phone: "", city: "Paris", bio: "", referredBy: `  Agence   Hôtesses Plus ${"x".repeat(200)}` });
    const [row] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(row.referredBy?.startsWith("Agence Hôtesses Plus")).toBe(true);
    expect(row.referredBy).toHaveLength(120);
  });

  it("ajoute jusqu'à trois spécialités « Autre » et les conserve à l'enregistrement suivant", async () => {
    const f = await newFreelancer();
    const input = { roles: ["commercial"], languages: ["Français"], hourlyRateCents: 4500 };
    await freelancerProfile(db, f, { ...input, specialties: ["Tech & SaaS"], otherSpecialties: ["Cosmétique", "cosmetique", "tech & saas", "x", "Œnologie"] });
    let [row] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(row.specialties).toEqual(["Tech & SaaS", "Cosmétique", "Œnologie"]);
    await freelancerProfile(db, row, { ...input, specialties: row.specialties, otherSpecialties: ["", "", ""] });
    [row] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect(row.specialties).toEqual(["Tech & SaaS", "Cosmétique", "Œnologie"]);
    await expect(freelancerProfile(db, row, { ...input, specialties: ["Tech & SaaS"], otherSpecialties: ["A1", "B2", "C3", "D4"] })).rejects.toThrow(/Trois spécialités/);
  });

  it("la suppression du compte efface photo, villes, parrainage et réseaux", async () => {
    const f = await newFreelancer();
    await freelancerIdentity(db, f.userId, { firstName: "Lina", lastName: "Martin", phone: "", city: "Paris", bio: "", otherCities: ["Lille"], referredBy: "Karim" });
    await setFreelancerPhoto(db, f.id, { data: png(300, 300), name: "moi.png" });
    const [before] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    await deleteAccount(db, f.userId);
    const [after] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, f.id));
    expect([after.photoPath, after.otherCities, after.referredBy, after.linkedinUrl, after.instagramUrl]).toEqual([null, [], null, null, null]);
    expect(onDisk(before.photoPath!)).toBe(false);
  });
});
