"use server";

import { fetchMissingLogos } from "@/lib/services/event-logos";
import { audit } from "@/lib/notify";
import { authorizeContact } from "@/lib/services/contact";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { eurosToCents, fail, file, parseHours, str, type FormState, oops, strs } from "@/lib/action";
import { requireAdmin } from "@/lib/auth/session";
import { PRICING_DEFAULTS } from "@/lib/domain";
import { confirmCompanySiret, reviewDocument, freelancerIdentity, freelancerProfile, freelancerSizes, removeFreelancerPhoto, setFreelancerPhoto } from "@/lib/services/accounts";
import { eventsWorkbookToCsv } from "@/lib/services/events-template";
import {
  importEventsCsv,
  markMessageHandled,
  refuseProposedEvent,
  removeCompanyLogo,
  removeEventLogo,
  saveEvent,
  setCompanyLogo,
  setFeaturedFreelancer,
  setPricing,
  validateProposedEvent,
} from "@/lib/services/admin";
import { chargeBooking, markPaymentReceived, markPayoutPaid, runPayouts } from "@/lib/services/billing";
import { advanceBookings } from "@/lib/services/booking";
import { cancelBooking } from "@/lib/services/cancellation";
import { issueCreditNote, markRefundedManually, refundCreditNote } from "@/lib/services/credit-notes";
import { autoValidateHours, validateAssignmentHours } from "@/lib/services/hours";
import { transcribeCard } from "@/lib/services/leads";
import { checkCompliance } from "@/lib/services/compliance";
import { purgeExpiredData } from "@/lib/services/privacy";
import { sendReminders } from "@/lib/services/reminders";
import { sendSignupReminders } from "@/lib/services/signup-reminders";
import { deleteReview, publishReview } from "@/lib/services/reviews";
import { readUpload } from "@/lib/storage";
import { appUrl, sendEmail } from "@/lib/integrations/email";

export async function saveEventAction(id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  let eventId: string;
  try {
    const admin = await requireAdmin();
    const logo = await readUpload(file(fd, "logo"), ["png", "jpg", "jpeg", "webp", "svg"]);
    eventId = await saveEvent(
      await getDb(),
      admin.id,
      id,
      {
        name: str(fd, "name"),
        kind: str(fd, "kind") === "foire" ? "foire" : "salon",
        city: str(fd, "city"),
        venue: str(fd, "venue"),
        startsOn: str(fd, "startsOn"),
        endsOn: str(fd, "endsOn"),
        setupOn: str(fd, "setupOn") || null,
        sector: str(fd, "sector"),
        specialty: str(fd, "specialty") || null,
        siteUrl: str(fd, "siteUrl") || null,
        color: str(fd, "color"),
        published: fd.get("published") === "on",
        verified: fd.get("verified") === "on",
        logoAuthorized: fd.get("logoAuthorized") === "on",
        logoSourceUrl: fd.has("logoSourceUrl") ? str(fd, "logoSourceUrl") || null : undefined,
      },
      logo,
    );
    // adresse du logo officiel indiquée sans fichier : téléchargement tout de suite (erreur visible sur la fiche)
    if (!logo && str(fd, "logoSourceUrl")) await fetchMissingLogos(await getDb(), { ids: [eventId], retryErrors: true, limit: 1, budgetMs: 15_000 });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  redirect(`/admin/salons/${eventId}?ok=1`);
}

export async function removeLogoAction(id: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await removeEventLogo(await getDb(), admin.id, id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: "Logo retiré." };
}

export async function importCsvAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const f = await readUpload(file(fd, "csv"), ["csv", "txt", "xlsx"]);
    if (!f) return { error: "Choisissez un fichier CSV ou Excel." };
    // le classeur Excel suit le même import que le CSV (mêmes colonnes, mêmes contrôles)
    const text = f.name.toLowerCase().endsWith(".xlsx") ? await eventsWorkbookToCsv(f.data) : f.data.toString("utf8");
    const db = await getDb();
    const res = await importEventsCsv(db, admin.id, text);
    // logos officiels : une première série tout de suite, le reste par la tâche planifiée ou le bouton dédié
    const logos = await fetchMissingLogos(db, { ids: res.createdIds, limit: 60, budgetMs: 40_000 });
    revalidatePath("/", "layout");
    const summary = [
      `${res.created} salon(s) importé(s)`,
      logos.fetched ? `${logos.fetched} logo(s) récupéré(s)` : null,
      logos.problems.length ? `${logos.problems.length} logo(s) à revoir` : null,
      logos.remaining ? `${logos.remaining} logo(s) encore à récupérer` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const notes = [...res.errors, ...res.warnings, ...logos.problems.map((p) => `${p.name} : ${p.message}`)];
    return res.errors.length ? { error: `${summary}. ${notes.slice(0, 6).join(" · ")}` } : { ok: `${summary}.${notes.length ? ` ${notes.slice(0, 6).join(" · ")}` : ""}` };
  } catch (e) {
    return fail(e);
  }
}

export async function setPricingAction(key: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const def = PRICING_DEFAULTS[key];
    const raw = str(fd, "value");
    const value =
      def?.unit === "bps" ? Math.round(Number(raw.replace(",", ".")) * 100) : def?.unit === "days" ? Number(raw) : eurosToCents(raw);
    const when = str(fd, "effectiveFrom");
    const effectiveFrom = when ? new Date(`${when}T00:00:00`) : new Date();
    await setPricing(await getDb(), admin.id, key, value, effectiveFrom);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: "Réglage enregistré." };
}

export async function reviewDocAction(docId: string, status: "valide" | "refuse", _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    if (status === "refuse" && !str(fd, "comment")) return { error: "Indiquez ce qui est à corriger." };
    await reviewDocument(await getDb(), docId, admin.id, status, str(fd, "comment"), str(fd, "issuedOn") || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return {};
}

export async function confirmCompanyAction(companyId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await confirmCompanySiret(await getDb(), admin.id, companyId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Identité de l’entreprise confirmée." };
}

/** Logo de référence d'une entreprise et accord écrit pour l'afficher sur les profils publics (lib/services/admin.ts). */
export async function companyLogoAction(companyId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const logo = await readUpload(file(fd, "logo"), ["png", "jpg", "jpeg", "webp", "svg"]);
    await setCompanyLogo(await getDb(), admin.id, companyId, { logo, reference: fd.get("reference") === "on" });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/profils");
  return { ok: "Logo de l’entreprise enregistré." };
}

export async function removeCompanyLogoAction(companyId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await removeCompanyLogo(await getDb(), admin.id, companyId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/profils");
  return { ok: "Logo de l’entreprise retiré." };
}

export async function freelancerStatusAction(freelancerId: string, status: "valide" | "refuse"): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const db = await getDb();
    await db.update(s.freelancers).set({ status }).where(eq(s.freelancers.id, freelancerId));
    await audit(db, admin.id, "freelancer.status", "freelancer", freelancerId, { status });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return {};
}

/** « Notre top commercial » de la page d'accueil : un seul profil à la fois. */
export async function featureFreelancerAction(freelancerId: string, featured: boolean): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await setFeaturedFreelancer(await getDb(), admin.id, freelancerId, featured);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/profils");
  return {
    ok: featured
      ? "Profil mis à l’honneur. Le commercial est prévenu ; il apparaît sur l’accueil et /profils dès qu’il donne son accord dans « Mon profil »."
      : "Profil retiré de l’accueil et de /profils.",
  };
}

export async function adminValidateHours(assignmentId: string, companyId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const raw = str(fd, "hours");
    const minutes = raw ? parseHours(raw) : undefined;
    if (minutes !== undefined && !Number.isFinite(minutes)) return { error: "Heures invalides : indiquez par exemple 16 ou 15:30." };
    // arbitrage : décision définitive, sans nouvel aller-retour avec le commercial
    await validateAssignmentHours(await getDb(), assignmentId, companyId, admin.id, minutes, { final: true });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Heures arbitrées et validées." };
}

export async function issueCreditNoteAction(invoiceId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const note = await issueCreditNote(await getDb(), admin.id, invoiceId, { amountTtcCents: eurosToCents(str(fd, "amount")), reason: str(fd, "reason") });
    revalidatePath("/admin", "layout");
    return { ok: `Avoir ${note.number} émis${note.refundStatus === "rembourse" ? " et remboursé" : note.refundStatus === "en_cours" ? ", remboursement en cours" : ""}.` };
  } catch (e) {
    return fail(e);
  }
}

export async function retryRefundAction(creditNoteId: string): Promise<FormState> {
  try {
    await requireAdmin();
    await refundCreditNote(await getDb(), creditNoteId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Remboursement relancé." };
}

export async function markRefundedAction(creditNoteId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await markRefundedManually(await getDb(), admin.id, creditNoteId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Avoir marqué comme remboursé." };
}

/** Coordonnées débloquées pour une réservation (contrat signé, paiement reçu). */
export async function authorizeContactAction(bookingId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await authorizeContact(await getDb(), admin.id, bookingId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Contact autorisé : l’entreprise et les commerciaux ont reçu les coordonnées." };
}

/** Paiement à la main : virement de l'entreprise reçu. */
export async function markPaymentReceivedAction(paymentId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await markPaymentReceived(await getDb(), admin.id, paymentId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Paiement noté comme reçu : la paie des commerciaux est programmée." };
}

/** Paiement à la main : virement au commercial effectué. */
export async function markPayoutPaidAction(payoutId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await markPayoutPaid(await getDb(), admin.id, payoutId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Virement noté comme fait." };
}

export async function retryPaymentAction(paymentId: string): Promise<FormState> {
  try {
    await requireAdmin();
    const db = await getDb();
    await db.update(s.payments).set({ status: "en_attente", error: null }).where(eq(s.payments.id, paymentId));
    await chargeBooking(db, paymentId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Paiement relancé." };
}

export async function adminCancelAction(bookingId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    if (fd.get("confirm") !== "on") return { error: "Cochez la case pour confirmer l’annulation." };
    const db = await getDb();
    const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, bookingId));
    await cancelBooking(db, b, admin.id, { waive: fd.get("waive") === "on" });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin", "layout");
  return { ok: "Réservation annulée." };
}

export async function runJobsAction(): Promise<FormState> {
  try {
    await requireAdmin();
    const db = await getDb();
    const a = await advanceBookings(db);
    const r = await sendReminders(db);
    const h = await autoValidateHours(db);
    const p = await runPayouts(db);
    const purged = await purgeExpiredData(db);
    const c = await checkCompliance(db);
    const signups = await sendSignupReminders(db);
    revalidatePath("/admin", "layout");
    return {
      ok: `Tâches exécutées : ${a} changement(s) de statut, ${r} rappel(s), ${h} validation(s) automatique(s), ${p} virement(s), ${purged.leads} lead(s) purgé(s), ${c.reminders} relance(s) URSSAF, ${c.rechecked} SIRET recontrôlé(s), ${signups} relance(s) d’inscription.`,
    };
  } catch (e) {
    return fail(e);
  }
}

export async function transcribeAction(cardId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await transcribeCard(await getDb(), cardId, admin.id, {
      nom: str(fd, "nom"),
      prenom: str(fd, "prenom"),
      societe: str(fd, "societe"),
      fonction: str(fd, "fonction"),
      email: str(fd, "email"),
      telephone: str(fd, "telephone"),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/cartes");
  return { ok: "Carte saisie." };
}

export async function deleteReviewAction(reviewId: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await deleteReview(await getDb(), admin.id, reviewId);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/avis");
  revalidatePath("/");
  return { ok: "Avis supprimé, note recalculée." };
}

export async function publishReviewAction(reviewId: string, on: boolean): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await publishReview(await getDb(), admin.id, reviewId, on);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/avis");
  revalidatePath("/");
  return { ok: on ? "Avis publié sur la page d’accueil." : "Avis retiré de la page d’accueil." };
}

export async function handleMessageAction(id: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await markMessageHandled(await getDb(), admin.id, id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/messages");
  return {};
}

/**
 * E-mail de test (vérifie domaine, clé et expéditeur Resend) : à l'administrateur connecté, ou à une autre adresse
 * pour comparer les messageries (Outlook filtre souvent un domaine d'envoi neuf que Gmail accepte).
 */
export async function sendTestEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const to = str(fd, "to").toLowerCase() || admin.email;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return { error: "Adresse e-mail invalide." };
    const res = await sendEmail(
      {
        to,
        subject: "E-mail de test stand-by",
        text: `Bonjour ${admin.firstName},\n\nCet e-mail confirme que l’envoi fonctionne depuis ${appUrl()}.`,
        link: { label: "Ouvrir le journal des e-mails", href: "/admin/emails" },
        category: "test",
      },
      await getDb(),
    );
    revalidatePath("/admin/emails");
    if (res.status === "echec") return { error: `Échec de l’envoi : ${res.error}` };
    return { ok: res.status === "envoye" ? `E-mail envoyé à ${to} (Resend ${res.id}).` : `Resend n’est pas configuré : e-mail simulé, visible ci-dessous.` };
  } catch (e) {
    return fail(e);
  }
}

/** Salon proposé par une entreprise : publié, l'entreprise peut envoyer sa réservation. */
export async function validateEventAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await validateProposedEvent(await getDb(), admin.id, id, { verified: fd.get("verified") === "on" });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: "Salon validé et publié : l’entreprise est prévenue." };
}

/** Salon proposé refusé (motif transmis à l'entreprise), éventuellement rattaché à un salon existant. */
export async function refuseEventAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    await refuseProposedEvent(await getDb(), admin.id, id, str(fd, "reason"), str(fd, "replacement") || null);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/", "layout");
  return { ok: "Salon refusé : l’entreprise est prévenue." };
}

// ——— Fiche d'un commercial (/admin/inscrits/[id]) : mêmes contrôles que son propre profil, modifications journalisées ———

async function freelancerById(id: string) {
  const db = await getDb();
  const [f] = await db.select().from(s.freelancers).where(eq(s.freelancers.id, id));
  return { db, f };
}

export async function adminFreelancerIdentityAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const { db, f } = await freelancerById(id);
    if (!f) return oops("Profil introuvable.");
    const linkedin = str(fd, "linkedin");
    const instagram = str(fd, "instagram");
    await freelancerIdentity(db, f.userId, {
      firstName: str(fd, "firstName"),
      lastName: str(fd, "lastName"),
      phone: str(fd, "phone"),
      city: str(fd, "city"),
      bio: str(fd, "bio"),
      // réseaux contrôlés s'il y en a au moins un (les anciens profils peuvent ne pas en avoir)
      ...(linkedin || instagram ? { linkedin, instagram } : {}),
      otherCities: strs(fd, "otherCity"),
      referredBy: str(fd, "referredBy"),
    });
    await audit(db, admin.id, "freelancer.admin_update", "freelancer", f.id, { fields: ["identite", "villes", "presentation", "parrainage", "reseaux"] });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/inscrits", "layout");
  revalidatePath("/");
  return { ok: "Identité et villes enregistrées." };
}

export async function adminFreelancerSkillsAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const { db, f } = await freelancerById(id);
    if (!f) return oops("Profil introuvable.");
    await freelancerProfile(db, f, {
      roles: strs(fd, "roles"),
      specialties: strs(fd, "specialties"),
      otherSpecialties: strs(fd, "otherSpecialty"),
      languages: strs(fd, "languages"),
      otherLanguage: str(fd, "otherLanguage"),
      hourlyRateCents: eurosToCents(str(fd, "rate")),
    });
    await freelancerSizes(db, f, { top: str(fd, "top"), pants: str(fd, "pants"), shoe: str(fd, "shoe") });
    await audit(db, admin.id, "freelancer.admin_update", "freelancer", f.id, { fields: ["postes", "specialites", "langues", "tarif", "tailles"] });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/inscrits", "layout");
  revalidatePath("/");
  return { ok: "Postes, spécialités, langues, tarif et tailles enregistrés." };
}

export async function adminFreelancerPhotoAction(id: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const { db, f } = await freelancerById(id);
    if (!f) return oops("Profil introuvable.");
    const photo = await readUpload(file(fd, "photo"), ["png", "jpg", "jpeg", "webp"]);
    if (!photo) return oops("Choisissez une photo.");
    await setFreelancerPhoto(db, f.id, photo, admin.id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/inscrits", "layout");
  revalidatePath("/");
  return { ok: "Photo enregistrée." };
}

export async function adminRemoveFreelancerPhotoAction(id: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const { db, f } = await freelancerById(id);
    if (!f) return oops("Profil introuvable.");
    await removeFreelancerPhoto(db, f.id, admin.id);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/admin/inscrits", "layout");
  revalidatePath("/");
  return { ok: "Photo retirée." };
}

/** Logos officiels encore à télécharger (adresse connue) : un lot tout de suite, en reprenant les erreurs si demandé. */
export async function fetchLogosAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await requireAdmin();
    const res = await fetchMissingLogos(await getDb(), { limit: 60, budgetMs: 45_000, retryErrors: fd.get("retry") === "on" });
    revalidatePath("/", "layout");
    const notes = res.problems.slice(0, 6).map((p) => `${p.name} : ${p.message}`).join(" · ");
    return { ok: `${res.fetched} logo(s) récupéré(s)${res.remaining ? `, ${res.remaining} encore à récupérer` : ""}.${notes ? ` ${notes}` : ""}` };
  } catch (e) {
    return fail(e);
  }
}
