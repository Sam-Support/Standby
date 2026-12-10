"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { billingFields, eurosToCents, done, fail, oops, file, files, parseHours, str, strs, type FormState } from "@/lib/action";
import { localRedirect } from "@/lib/i18n/server";
import { getCurrentUser, requireFreelancer } from "@/lib/auth/session";
import { DOCUMENT_TYPES, type DocumentKey } from "@/lib/domain";
import {
  freelancerBilling,
  freelancerIdentity,
  freelancerProfile,
  freelancerSizes,
  removeFreelancerPhoto,
  requireVerifiedEmail,
  setFreelancerPhoto,
  setPublicProfileConsent,
  stripeOnboarding,
  uploadFreelancerDocument,
} from "@/lib/services/accounts";
import { respondToMission, withdrawFromMission } from "@/lib/services/booking";
import { declareHours, respondToAdjustment } from "@/lib/services/hours";
import { sendBatches, uploadCards, uploadLeadFile } from "@/lib/services/leads";
import { readUpload } from "@/lib/storage";

async function me() {
  const f = await requireFreelancer();
  const user = (await getCurrentUser())!;
  return { f, user, db: await getDb() };
}

export async function respond(assignmentId: string, accept: boolean): Promise<FormState> {
  try {
    const { user, db } = await me();
    if (accept) requireVerifiedEmail(user);
    await respondToMission(db, assignmentId, user.id, accept);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done(accept ? "Mission acceptée. L’exposant est prévenu." : "Mission refusée.");
}

export async function declare(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const { user, db } = await me();
    const entries = strs(fd, "day").map((day) => ({ day, minutes: parseHours(str(fd, `h_${day}`)) }));
    if (entries.some((e) => !Number.isFinite(e.minutes))) return oops("Heures invalides : indiquez par exemple 8 ou 7:30.");
    await declareHours(db, assignmentId, user.id, entries);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Heures déclarées. L’exposant les valide après l’événement.");
}

export async function withdraw(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  let replaced = false;
  try {
    const { user, db } = await me();
    if (fd.get("confirm") !== "on") return oops("Cochez la case pour confirmer votre désistement.");
    ({ replaced } = await withdrawFromMission(db, assignmentId, user.id, str(fd, "reason")));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done(
    replaced
      ? "Désistement enregistré : un remplaçant a reçu la mission et l’exposant est prévenu."
      : "Désistement enregistré. Aucun remplaçant n’est libre pour l’instant : l’équipe Stand-By prend le relais auprès de l’exposant.",
  );
}

export async function answerAdjustment(assignmentId: string, accept: boolean, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const { user, db } = await me();
    await respondToAdjustment(db, assignmentId, user.id, accept, str(fd, "reason"));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done(accept ? "Ajustement accepté : la paie part après la facturation de l’exposant." : "Contestation envoyée : l’équipe Stand-By arbitre et vous tient informé·e.");
}

export async function uploadLeadsAction(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const { user, db } = await me();
    const upload = await readUpload(file(fd, "file"), ["xlsx"]);
    if (!upload) return oops("Choisissez un fichier Excel (.xlsx).");
    const res = await uploadLeadFile(db, assignmentId, user.id, upload);
    revalidatePath(`/commercial/leads/${assignmentId}`);
    return done(`${res.batch.rowsCount} lignes lues · ${res.mapping.recognized}/${res.mapping.recognized + res.mapping.missing.length} colonnes reconnues.`);
  } catch (e) {
    return fail(e);
  }
}

export async function uploadCardsAction(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const { user, db } = await me();
    const uploads = [];
    for (const f of files(fd, "cards")) {
      const u = await readUpload(f, ["jpg", "jpeg", "png", "webp"]);
      if (u) uploads.push(u);
    }
    const res = await uploadCards(db, assignmentId, user.id, uploads);
    revalidatePath(`/commercial/leads/${assignmentId}`);
    return done(
      res.read === res.uploaded
        ? `${res.uploaded} carte(s) lue(s) automatiquement.`
        : res.read
          ? `${res.uploaded} photo(s) reçue(s), ${res.read} lue(s) automatiquement ; les autres sont saisies par l’équipe sous 24 h.`
          : `${res.uploaded} photo(s) reçue(s) : elles sont saisies par l’équipe sous 24 h.`,
    );
  } catch (e) {
    return fail(e);
  }
}

export async function sendLeads(assignmentId: string): Promise<FormState> {
  try {
    const { user, db } = await me();
    const { leads, pendingCards } = await sendBatches(db, assignmentId, user.id);
    revalidatePath(`/commercial/leads/${assignmentId}`);
    return done(
      `${leads} lead(s) envoyé(s) à l’entreprise${pendingCards ? ` ; ${pendingCards} carte(s) de visite lui parviendront après saisie par l’équipe (sous 24 h)` : ""}.`,
    );
  } catch (e) {
    return fail(e);
  }
}

export async function updateIdentityAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { f, user, db } = await me();
    await freelancerIdentity(db, user.id, {
      firstName: str(fd, "firstName") || user.firstName,
      lastName: str(fd, "lastName") || user.lastName,
      phone: str(fd, "phone"),
      city: str(fd, "city") || f.city,
      bio: str(fd, "bio"),
      linkedin: str(fd, "linkedin"),
      instagram: str(fd, "instagram"),
      otherCities: strs(fd, "otherCity"),
      referredBy: str(fd, "referredBy"),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Profil mis à jour.");
}

export async function updatePhotoAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { f, db } = await me();
    const photo = await readUpload(file(fd, "photo"), ["png", "jpg", "jpeg", "webp"]);
    if (!photo) return oops("Choisissez une photo.");
    await setFreelancerPhoto(db, f.id, photo);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Photo enregistrée.");
}

export async function removePhotoAction(): Promise<FormState> {
  try {
    const { f, db } = await me();
    await removeFreelancerPhoto(db, f.id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Photo retirée.");
}

/** Case « Profil public » : accord pour apparaître sur l'accueil et /profils quand l'équipe met le profil à l'honneur. */
export async function publicProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const consent = fd.get("consent") === "on";
  try {
    const { f, db } = await me();
    await setPublicProfileConsent(db, f.id, consent);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  revalidatePath("/");
  revalidatePath("/profils");
  return done(consent ? "Accord enregistré : votre profil peut apparaître sur les pages publiques." : "Accord retiré : votre profil n’apparaît plus sur les pages publiques.");
}

export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { f, db } = await me();
    await freelancerProfile(db, f, {
      roles: strs(fd, "roles"),
      specialties: strs(fd, "specialties"),
      otherSpecialties: strs(fd, "otherSpecialty"),
      languages: strs(fd, "languages"),
      otherLanguage: str(fd, "otherLanguage"),
      hourlyRateCents: eurosToCents(str(fd, "rate")),
    });
    await freelancerSizes(db, f, { top: str(fd, "top"), pants: str(fd, "pants"), shoe: str(fd, "shoe") });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Postes, langues, tarif et tailles mis à jour.");
}

export async function updateBillingAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const { f, db } = await me();
    await freelancerBilling(db, f, billingFields(fd));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial", "layout");
  return done("Informations de facturation enregistrées.");
}

export async function uploadDocAction(type: DocumentKey, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const { f, db } = await me();
    if (!Object.hasOwn(DOCUMENT_TYPES, type)) return oops("Document introuvable.");
    const upload = await readUpload(file(fd, "doc"), ["pdf", "jpg", "jpeg", "png"]);
    if (!upload) return oops("Choisissez un fichier.");
    await uploadFreelancerDocument(db, f, type, upload, type === "urssaf" ? str(fd, "issuedOn") : null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/commercial/profil");
  return done("Document reçu : il sera vérifié par l’équipe.");
}

export async function stripeSetupAction(): Promise<FormState> {
  let url: string | null = null;
  try {
    const { f, user, db } = await me();
    url = await stripeOnboarding(db, f, user.email);
  } catch (e) {
    return fail(e);
  }
  if (url) return localRedirect(url);
  revalidatePath("/commercial", "layout");
  return done("Virements activés (mode simulé : aucun compte Stripe configuré).");
}
