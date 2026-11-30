import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { createPgliteDb, type Db } from "@/db";
import * as s from "@/db/schema";
import { upcomingEvents } from "@/lib/queries";
import { refuseProposedEvent, saveEvent, validateProposedEvent } from "./admin";
import { BookingError, confirmationIssues, createDraft, getCompanyBooking, saveEventStep, startDraft } from "./booking";
import { proposeEvent, type ProposalInput } from "./event-proposals";

let db: Db;
let adminId: string;
let lumen: { id: string; ownerId: string };

async function newCompany(name: string) {
  const ownerId = randomUUID();
  await db.insert(s.profiles).values({ id: ownerId, email: `${randomUUID()}@exemple.fr`, role: "exposant", firstName: "Test", lastName: name, emailVerifiedAt: new Date() });
  const [c] = await db.insert(s.companies).values({ ownerId, name, siret: "83452190700024", onboardingStep: 5, billingAddress: "1 rue du Test, Paris" }).returning();
  return { id: c.id, ownerId };
}

const salon = (name: string, over: Partial<ProposalInput> = {}): ProposalInput => ({
  name,
  kind: "salon",
  city: "Rennes",
  startsOn: "2027-06-08",
  endsOn: "2027-06-10",
  siteUrl: "salon-test.example",
  ...over,
});

beforeAll(async () => {
  db = await createPgliteDb(null, true);
  const [admin] = await db.select().from(s.profiles).where(eq(s.profiles.role, "admin"));
  adminId = admin.id;
  const [c] = await db.select().from(s.companies).where(eq(s.companies.name, "Maison Lumen"));
  lumen = { id: c.id, ownerId: c.ownerId };
});

describe("salons proposés par les entreprises", () => {
  it("reste réservé à l'entreprise qui l'a proposé tant que l'équipe ne l'a pas validé", async () => {
    const other = await newCompany("Autre Société");
    const { eventId, slug } = await proposeEvent(db, { companyId: lumen.id, userId: lumen.ownerId }, salon("Salon Breton de l'Emballage"));

    expect((await upcomingEvents(db)).some((e) => e.id === eventId)).toBe(false);
    const mine = (await upcomingEvents(db, { includePendingFor: lumen.id })).find((e) => e.id === eventId);
    expect(mine?.pending).toBe(true);
    expect((await upcomingEvents(db, { includePendingFor: other.id })).some((e) => e.id === eventId)).toBe(false);

    // une autre entreprise ne peut ni le choisir par son identifiant, ni l'ouvrir par son adresse
    const theirs = await createDraft(db, other.id);
    await expect(saveEventStep(db, theirs, { eventId, days: ["2027-06-08"], startTime: "09:00", endTime: "18:00", stand: "" })).rejects.toThrow(BookingError);
    expect((await startDraft(db, other.id, slug)).eventId).toBeNull();
  });

  it("bloque l'envoi de la réservation jusqu'à la validation, puis prévient l'entreprise", async () => {
    const draft = await createDraft(db, lumen.id);
    const { eventId, bookingId } = await proposeEvent(
      db,
      { companyId: lumen.id, userId: lumen.ownerId, bookingId: draft.id },
      salon("Foire Expo du Morbihan", { kind: "foire", city: "Vannes", startsOn: "2027-05-14", endsOn: "2027-05-17" }),
    );
    expect(bookingId).toBe(draft.id);
    let b = (await getCompanyBooking(db, draft.id, lumen.id))!;
    expect(b.eventId).toBe(eventId);
    expect(b.days).toEqual(["2027-05-14", "2027-05-15", "2027-05-16", "2027-05-17"]);
    expect((await confirmationIssues(db, b)).some((i) => i.includes("en cours de validation"))).toBe(true);

    await validateProposedEvent(db, adminId, eventId, { verified: true });
    b = (await getCompanyBooking(db, draft.id, lumen.id))!;
    expect((await confirmationIssues(db, b)).some((i) => i.includes("validation"))).toBe(false);
    expect((await upcomingEvents(db)).some((e) => e.id === eventId)).toBe(true);
    const [note] = await db
      .select()
      .from(s.notifications)
      .where(and(eq(s.notifications.userId, lumen.ownerId), like(s.notifications.title, "Salon validé%")));
    expect(note.link).toBe(`/reserver/${draft.id}/recap`);
  });

  it("refuse avec un motif et rattache les réservations au salon existant (doublon)", async () => {
    const existing = await saveEvent(db, adminId, null, {
      name: "Salon de l'Habitat de Brest",
      kind: "salon",
      city: "Brest",
      startsOn: "2027-03-12",
      endsOn: "2027-03-15",
      sector: "Habitat",
      published: true,
      verified: true,
      logoAuthorized: false,
    });
    const draft = await createDraft(db, lumen.id);
    const { eventId } = await proposeEvent(
      db,
      { companyId: lumen.id, userId: lumen.ownerId, bookingId: draft.id },
      salon("Habitat Expo Finistère", { city: "Brest", startsOn: "2027-03-12", endsOn: "2027-03-15" }),
    );
    await expect(refuseProposedEvent(db, adminId, eventId, "  ")).rejects.toThrow(/motif/);
    await refuseProposedEvent(db, adminId, eventId, "Déjà au calendrier.", existing);
    const b = (await getCompanyBooking(db, draft.id, lumen.id))!;
    expect(b.eventId).toBe(existing);
    const [row] = await db.select().from(s.events).where(eq(s.events.id, eventId));
    expect([row.reviewStatus, row.published, row.reviewNote]).toEqual(["refuse", false, "Déjà au calendrier."]);
  });

  it("refuse un salon déjà au calendrier et limite les propositions en attente", async () => {
    await saveEvent(db, adminId, null, {
      name: "Foire de Caen 2027",
      kind: "foire",
      city: "Caen",
      startsOn: "2027-09-17",
      endsOn: "2027-09-27",
      sector: "Grand public",
      published: true,
      verified: false,
      logoAuthorized: false,
    });
    const c = await newCompany("Société Pressée");
    await expect(
      proposeEvent(db, { companyId: c.id, userId: c.ownerId }, salon("Foire internationale de Caen", { kind: "foire", city: "Caen", startsOn: "2027-09-18", endsOn: "2027-09-20" })),
    ).rejects.toThrow(/déjà au calendrier/);

    for (const [i, city] of ["Albi", "Auch", "Agen", "Arles", "Autun"].entries()) {
      await proposeEvent(db, { companyId: c.id, userId: c.ownerId }, salon(`Salon numéro ${i + 1}`, { city }));
    }
    await expect(proposeEvent(db, { companyId: c.id, userId: c.ownerId }, salon("Salon numéro 6", { city: "Alès" }))).rejects.toThrow(/5 salons en attente/);
  });

  it("contrôle les dates proposées", async () => {
    const c = await newCompany("Société Dates");
    const ctx = { companyId: c.id, userId: c.ownerId };
    await expect(proposeEvent(db, ctx, salon("Salon Passé", { startsOn: "2020-01-10", endsOn: "2020-01-12" }))).rejects.toThrow(/deux prochaines années/);
    await expect(proposeEvent(db, ctx, salon("Salon À L'envers", { startsOn: "2027-06-10", endsOn: "2027-06-08" }))).rejects.toThrow(/fermeture/);
    await expect(proposeEvent(db, ctx, salon("Salon Interminable", { startsOn: "2027-06-01", endsOn: "2027-07-15" }))).rejects.toThrow(/31 jours/);
    await expect(proposeEvent(db, ctx, salon("", {}))).rejects.toThrow(/nom, la ville/);
  });
});
