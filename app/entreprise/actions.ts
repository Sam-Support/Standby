"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { done, fail, oops, file, parseHours, str, type FormState, eurosToCents } from "@/lib/action";
import { getCurrentUser, requireCompany } from "@/lib/auth/session";
import { companyIdentity, companyLeadFormat, companyReferents, companyWeb } from "@/lib/services/accounts";
import { validateAssignmentHours } from "@/lib/services/hours";
import { parseLeadWorkbook } from "@/lib/services/leads";
import { submitReview } from "@/lib/services/reviews";
import { proposeEvent } from "@/lib/services/event-proposals";
import { localRedirect } from "@/lib/i18n/server";
import { readUpload } from "@/lib/storage";

export async function validateHours(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  let adjusted = false;
  try {
    const company = await requireCompany();
    const user = await getCurrentUser();
    const raw = str(fd, "hours");
    const minutes = raw ? parseHours(raw) : undefined;
    if (minutes !== undefined && !Number.isFinite(minutes)) return oops("Heures invalides : indiquez par exemple 16 ou 15:30.");
    const leads = str(fd, "qualifiedLeads");
    const sales = str(fd, "sales");
    ({ adjusted } = await validateAssignmentHours(await getDb(), assignmentId, company.id, user!.id, minutes, {
      note: str(fd, "note"),
      ...(leads ? { qualifiedLeads: Number(leads) } : {}),
      ...(sales ? { salesCents: eurosToCents(sales) } : {}),
    }));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done(adjusted ? "Ajustement envoyé : le commercial a 48 h pour l’accepter ou le contester." : "Heures validées.");
}

export async function reviewAction(assignmentId: string, _: FormState, fd: FormData): Promise<FormState> {
  try {
    const company = await requireCompany();
    await submitReview(await getDb(), company.id, assignmentId, Number(str(fd, "rating")), str(fd, "comment"), fd.get("publicConsent") === "on");
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done("Merci, votre avis est publié.");
}

export async function updateIdentity(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const company = await requireCompany();
    await companyIdentity(await getDb(), company.ownerId, {
      name: str(fd, "name"),
      siret: str(fd, "siret"),
      sector: str(fd, "sector"),
      size: str(fd, "size"),
      billingAddress: str(fd, "billingAddress"),
      vatNumber: str(fd, "vatNumber"),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done("Société mise à jour.");
}

export async function updateWeb(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const company = await requireCompany();
    const brochure = await readUpload(file(fd, "brochure"), ["pdf", "ppt", "pptx"]);
    await companyWeb(await getDb(), company, { website: str(fd, "website"), linkedin: str(fd, "linkedin"), brochure });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done("Site, LinkedIn et plaquette mis à jour.");
}

export async function updateReferents(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const company = await requireCompany();
    const names = fd.getAll("ref_name").map(String);
    const titles = fd.getAll("ref_title").map(String);
    const phones = fd.getAll("ref_phone").map(String);
    await companyReferents(await getDb(), company, names.map((name, i) => ({ name, title: titles[i] ?? "", phone: phones[i] ?? "" })));
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done("Référents mis à jour.");
}

export async function updateLeadFormat(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const company = await requireCompany();
    let columns = str(fd, "columns")
      .split(/[\n;,]/)
      .map((c) => c.trim())
      .filter(Boolean);
    const template = await readUpload(file(fd, "template"), ["xlsx"]);
    if (template) columns = (await parseLeadWorkbook(template.data)).headers;
    await companyLeadFormat(await getDb(), company, {
      mode: str(fd, "mode") as "excel" | "crm" | "standard",
      columns,
      crmProvider: "HubSpot",
      crmAdminEmail: str(fd, "crmAdminEmail"),
    });
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return done("Format des leads mis à jour.");
}

/** « Ajouter un événement » : retour au choix du salon de la réservation en cours, sinon nouvelle réservation sur ce salon. */
export async function proposeEventAction(_: FormState, fd: FormData): Promise<FormState> {
  let next: string;
  try {
    const company = await requireCompany();
    const user = await getCurrentUser();
    const reservation = str(fd, "reservation");
    const res = await proposeEvent(
      await getDb(),
      { companyId: company.id, userId: user!.id, bookingId: reservation || null },
      {
        name: str(fd, "name"),
        kind: str(fd, "kind") === "foire" ? "foire" : "salon",
        city: str(fd, "city"),
        venue: str(fd, "venue"),
        startsOn: str(fd, "startsOn"),
        endsOn: str(fd, "endsOn"),
        setupOn: str(fd, "setupOn") || null,
        siteUrl: str(fd, "siteUrl"),
        sector: str(fd, "sector"),
        note: str(fd, "note"),
      },
    );
    next = res.bookingId ? `/reserver/${res.bookingId}/evenement?ajoute=1` : `/reserver/nouveau?salon=${res.slug}`;
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/entreprise", "layout");
  return localRedirect(next);
}
