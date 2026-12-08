import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const textArray = (name: string) => text(name).array().notNull().default(sql`'{}'::text[]`);

export const userRole = pgEnum("user_role", ["exposant", "commercial", "admin"]);
export const eventKind = pgEnum("event_kind", ["salon", "foire"]);
export const leadMode = pgEnum("lead_mode", ["excel", "crm", "standard"]);
export const freelancerStatus = pgEnum("freelancer_status", ["brouillon", "en_revue", "valide", "refuse"]);
export const documentType = pgEnum("document_type", ["identite", "urssaf", "rib", "siret"]);
export const reviewStatus = pgEnum("review_status", ["en_attente", "valide", "refuse"]);
// « standby » (tenue louée par la plateforme) n'est plus proposée depuis la migration 0012 : valeur gardée dans le
// type Postgres, qui ne permet pas d'en retirer une simplement
export const outfitMode = pgEnum("outfit_mode", ["exposant", "perso", "standby"]);
export const leadFrequency = pgEnum("lead_frequency", ["quotidien", "fin"]);
export const bookingStatus = pgEnum("booking_status", [
  "brouillon",
  "envoyee",
  "partielle",
  "confirmee",
  "en_cours",
  "heures_a_valider",
  "validee",
  "payee",
  "annulee",
]);
export const assignmentStatus = pgEnum("assignment_status", [
  "selectionne",
  "proposee",
  "acceptee",
  "refusee",
  "expiree",
  "annulee",
  "desistee", // désistement du commercial après acceptation
]);
// ajuste : total revu à la baisse par l'exposant, en attente de l'accord du commercial (48 h)
// conteste : refusé par le commercial, arbitrage par l'équipe Standby
export const timesheetStatus = pgEnum("timesheet_status", ["declare", "valide", "conteste", "ajuste"]);
export const paymentStatus = pgEnum("payment_status", ["en_attente", "en_cours", "reussi", "echoue"]);
export const refundStatus = pgEnum("refund_status", ["aucun", "en_cours", "rembourse", "echoue"]);
export const payoutStatus = pgEnum("payout_status", ["planifie", "transfere", "echoue"]);
export const leadSource = pgEnum("lead_source", ["xlsx", "cartes"]);
export const batchStatus = pgEnum("batch_status", ["brouillon", "envoye", "pousse_crm"]);
export const cardStatus = pgEnum("card_status", ["a_saisir", "saisie"]);

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey(), // = id du fournisseur d'identité (Supabase Auth ou local)
  email: text("email").notNull().unique(),
  role: userRole("role").notNull(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  phone: text("phone"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  locale: text("locale").notNull().default("fr"), // langue des e-mails et notifications (fr, en, es)
  // rebond définitif, plainte ou adresse bloquée signalés par Resend : nos e-mails n'arrivent plus
  emailUndeliverableAt: timestamp("email_undeliverable_at", { withTimezone: true }),
  emailUndeliverableReason: text("email_undeliverable_reason"),
  // incrémentée à chaque changement de mot de passe : les sessions ouvertes avant sont refusées
  sessionVersion: integer("session_version").notNull().default(0),
  // relances d'une inscription arrêtée en route ou d'une adresse non confirmée (lib/services/signup-reminders.ts)
  signupRemindersSent: integer("signup_reminders_sent").notNull().default(0),
  signupRemindedAt: timestamp("signup_reminded_at", { withTimezone: true }),
  createdAt: createdAt(),
});

// Compteurs de tentatives (connexion, mot de passe oublié, contact, inscription), fenêtre glissante simple
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer("count").notNull(),
});

// E-mails non envoyés faute de fournisseur (mode local / démo), consultables dans l'admin
// Journal des e-mails : simulés sans clé Resend, sinon suivis jusqu'à la remise (webhook Resend)
export const emailOutbox = pgTable(
  "email_outbox",
  {
    id: id(),
    to: text("to").notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    link: text("link"), // seulement pour les e-mails simulés : un lien de connexion ne doit pas rester en base
    category: text("category"),
    // simule, en_attente, envoye, delivre, differe, rebond, plainte, bloque, echec
    status: text("status").notNull().default("simule"),
    providerId: text("provider_id"),
    error: text("error"),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("email_outbox_provider_idx").on(t.providerId)],
);

// Utilisé uniquement par le fournisseur d'identité local (sans Supabase)
export const credentials = pgTable("credentials", {
  userId: uuid("user_id").primaryKey().references(() => profiles.id, { onDelete: "cascade" }),
  passwordHash: text("password_hash").notNull(),
});

export const passwordResets = pgTable(
  "password_resets",
  {
    token: text("token").primaryKey(),
    userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
  },
  (t) => [index("password_resets_user_idx").on(t.userId)],
);

export const companies = pgTable(
  "companies",
  {
    id: id(),
    ownerId: uuid("owner_id").notNull().references(() => profiles.id),
    name: text("name").notNull(),
    siret: text("siret").notNull(),
    siretVerified: boolean("siret_verified").notNull().default(false), // actif dans SIRENE et nom concordant (ou confirmé par l'admin)
    siretName: text("siret_name"), // nom enregistré dans SIRENE, comparé à la raison sociale saisie
    billingAddress: text("billing_address"), // mentions obligatoires des factures
    vatNumber: text("vat_number"),
    sector: text("sector"),
    size: text("size"),
    website: text("website"),
    linkedin: text("linkedin"),
    brochurePath: text("brochure_path"),
    brochureName: text("brochure_name"),
    // logo de référence, ajouté par l'équipe avec l'accord écrit de l'entreprise (date) : affiché sur le profil public
    // des commerciaux qui ont terminé une mission chez elle (public/companies/…, dimensions lues à l'envoi)
    logoPath: text("logo_path"),
    logoWidth: integer("logo_width"),
    logoHeight: integer("logo_height"),
    logoReferenceAt: timestamp("logo_reference_at", { withTimezone: true }),
    leadMode: leadMode("lead_mode").notNull().default("standard"),
    crmProvider: text("crm_provider"),
    crmAdminEmail: text("crm_admin_email"),
    stripeCustomerId: text("stripe_customer_id"),
    stripePaymentMethodId: text("stripe_payment_method_id"),
    onboardingStep: integer("onboarding_step").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index("companies_owner_idx").on(t.ownerId)],
);

export const companyReferents = pgTable(
  "company_referents",
  {
    id: id(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    title: text("title"),
    phone: text("phone"),
  },
  (t) => [index("company_referents_company_idx").on(t.companyId)],
);

export const leadTemplates = pgTable("lead_templates", {
  id: id(),
  companyId: uuid("company_id").references(() => companies.id, { onDelete: "cascade" }), // null = fiche standard Standby
  name: text("name").notNull(),
  columns: textArray("columns"),
  createdAt: createdAt(),
});

export const crmConnections = pgTable("crm_connections", {
  id: id(),
  companyId: uuid("company_id").notNull().unique().references(() => companies.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  status: text("status").notNull().default("en_attente"), // en_attente | connecte | erreur
  accessTokenEnc: text("access_token_enc"),
  refreshTokenEnc: text("refresh_token_enc"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  externalAccountId: text("external_account_id"),
  createdAt: createdAt(),
});

export const freelancers = pgTable("freelancers", {
  id: id(),
  userId: uuid("user_id").notNull().unique().references(() => profiles.id, { onDelete: "cascade" }),
  city: text("city").notNull().default(""),
  bio: text("bio"),
  roles: textArray("roles"), // le premier = poste principal
  specialties: textArray("specialties"),
  languages: textArray("languages"),
  hourlyRateCents: integer("hourly_rate_cents").notNull().default(0),
  topSize: text("top_size"),
  pantsSize: text("pants_size"),
  shoeSize: text("shoe_size"),
  siret: text("siret"),
  legalStatus: text("legal_status"),
  // contrôle SIRENE : actif | ferme | introuvable | inconnu (API injoignable), nom enregistré, date du contrôle
  siretStatus: text("siret_status").notNull().default("inconnu"),
  siretName: text("siret_name"),
  siretCheckedAt: timestamp("siret_checked_at", { withTimezone: true }),
  // tant qu'il est renseigné, le profil est retiré du matching (attestation expirée, établissement fermé…)
  blockedReason: text("blocked_reason"),
  // autofacturation : adresse et régime de TVA portés sur les factures, mandat accepté (sans lui, pas de mission)
  billingAddress: text("billing_address"),
  vatRegime: text("vat_regime").notNull().default("franchise"), // franchise | assujetti
  vatNumber: text("vat_number"),
  billingMandateAcceptedAt: timestamp("billing_mandate_accepted_at", { withTimezone: true }),
  billingMandateVersion: text("billing_mandate_version"),
  status: freelancerStatus("status").notNull().default("brouillon"),
  stripeAccountId: text("stripe_account_id"),
  payoutsEnabled: boolean("payouts_enabled").notNull().default(false),
  ratingX10: integer("rating_x10").notNull().default(0),
  ratingsCount: integer("ratings_count").notNull().default(0),
  missionsCount: integer("missions_count").notNull().default(0),
  acceptRateBps: integer("accept_rate_bps").notNull().default(10000),
  avatarColor: text("avatar_color").notNull().default("#82C9FF"),
  // profil mis à l'honneur par l'équipe (accueil « Notre top commercial », page publique /profils), choisi dans l'admin
  featuredSince: timestamp("featured_since", { withTimezone: true }),
  // accord du commercial pour apparaître sur les pages publiques (case dans « Mon profil ») : sans lui, rien n'est publié
  publicProfileConsentAt: timestamp("public_profile_consent_at", { withTimezone: true }),
  // réseaux du commercial (au moins un à l'inscription) : visibles seulement par l'équipe Stand-By
  linkedinUrl: text("linkedin_url"),
  instagramUrl: text("instagram_url"),
  // photo de profil (public/avatars/…), vue par les entreprises dès la sélection ; à défaut, initiales sur la couleur
  photoPath: text("photo_path"),
  // villes où le commercial peut aussi travailler, en plus de `city` (ville principale) : 2 au maximum
  otherCities: textArray("other_cities"),
  // « Je viens de la part de… » : vu seulement par l'équipe Stand-By
  referredBy: text("referred_by"),
  onboardingStep: integer("onboarding_step").notNull().default(1),
  createdAt: createdAt(),
});

export const freelancerDocuments = pgTable(
  "freelancer_documents",
  {
    id: id(),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id, { onDelete: "cascade" }),
    type: documentType("type").notNull(),
    path: text("path"), // absent quand la vérification vient de Stripe
    filename: text("filename").notNull(),
    source: text("source").notNull().default("depot"), // depot | stripe
    issuedOn: date("issued_on"), // date de délivrance (attestation URSSAF)
    validUntil: date("valid_until"), // échéance (attestation URSSAF : 6 mois)
    status: reviewStatus("status").notNull().default("en_attente"),
    comment: text("comment"),
    reviewedBy: uuid("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("freelancer_documents_type_idx").on(t.freelancerId, t.type)],
);

// Relances déjà envoyées pour un document (ex. « urssaf:j30:2027-04-15 »)
export const documentReminders = pgTable(
  "document_reminders",
  {
    documentId: uuid("document_id").notNull().references(() => freelancerDocuments.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.kind] })],
);

export const events = pgTable(
  "events",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    kind: eventKind("kind").notNull(),
    city: text("city").notNull(),
    venue: text("venue"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    setupOn: date("setup_on"),
    sector: text("sector").notNull(), // libellé affiché, ex. « Hôtellerie et restauration »
    specialty: text("specialty"), // spécialité de matching, ex. « Agro & restauration »
    siteUrl: text("site_url"),
    verifiedOn: date("verified_on"),
    logoPath: text("logo_path"),
    // dimensions lues à l'envoi (lib/logo.ts) : hors règle, le nom du salon s'affiche à la place du logo
    logoWidth: integer("logo_width"),
    logoHeight: integer("logo_height"),
    logoAuthorized: boolean("logo_authorized").notNull().default(false),
    color: text("color").notNull().default("#FFCD4A"),
    published: boolean("published").notNull().default(true),
    // salon proposé par une entreprise : en attente tant que l'équipe ne l'a pas validé (les autres : « valide »)
    reviewStatus: reviewStatus("review_status").notNull().default("valide"),
    submittedByCompanyId: uuid("submitted_by_company_id").references(() => companies.id, { onDelete: "set null" }),
    submittedBy: uuid("submitted_by"),
    proposalNote: text("proposal_note"),
    reviewNote: text("review_note"), // motif du refus, montré à l'entreprise
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by"),
    // logo officiel à télécharger (import Excel) ; dernière erreur de téléchargement, vide = à récupérer
    logoSourceUrl: text("logo_source_url"),
    logoFetchError: text("logo_fetch_error"),
    createdAt: createdAt(),
  },
  (t) => [index("events_submitted_by_company_idx").on(t.submittedByCompanyId)],
);

export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    ref: text("ref").notNull().unique(),
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").references(() => events.id),
    status: bookingStatus("status").notNull().default("brouillon"),
    days: date("days").array().notNull().default(sql`'{}'::date[]`),
    startTime: text("start_time").notNull().default("09:00"),
    endTime: text("end_time").notNull().default("18:00"),
    stand: text("stand"),
    outfit: outfitMode("outfit").notNull().default("exposant"),
    languages: textArray("languages"),
    referentId: uuid("referent_id").references(() => companyReferents.id),
    referentOtherName: text("referent_other_name"),
    referentOtherPhone: text("referent_other_phone"),
    highlights: text("highlights"),
    brief: text("brief"),
    brochurePath: text("brochure_path"),
    brochureName: text("brochure_name"),
    leadTemplateId: uuid("lead_template_id").references(() => leadTemplates.id),
    leadFrequency: leadFrequency("lead_frequency").notNull().default("quotidien"),
    quote: jsonb("quote"),
    totalHtCents: integer("total_ht_cents"),
    totalTtcCents: integer("total_ttc_cents"),
    cgvAcceptedAt: timestamp("cgv_accepted_at", { withTimezone: true }),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    // conditions appliquées à l'annulation : taux, frais facturés, indemnités des commerciaux
    cancellation: jsonb("cancellation"),
    // formule : équipe de stand, ou prospection autonome dans les allées (sans stand)
    offer: text("offer").notNull().default("stand"), // stand | prospection
    prospectionTarget: text("prospection_target"), // cibles de la prospection (formule prospection)
    // commission des commerciaux fixée par l'entreprise : par lead qualifié, ou en % des ventes réalisées sur le stand
    commissionType: text("commission_type").notNull().default("aucune"), // aucune | lead | vente
    commissionLeadCents: integer("commission_lead_cents").notNull().default(0),
    commissionSaleBps: integer("commission_sale_bps").notNull().default(0),
    // coordonnées entre l'entreprise et les commerciaux : masquées tant que l'équipe Stand-By n'a pas autorisé le contact
    contactAuthorizedAt: timestamp("contact_authorized_at", { withTimezone: true }),
    contactAuthorizedBy: uuid("contact_authorized_by"),
    createdAt: createdAt(),
  },
  (t) => [index("bookings_company_idx").on(t.companyId)],
);

// Rappels déjà envoyés (J-7, J-2) : un seul envoi par réservation et par type
export const bookingReminders = pgTable(
  "booking_reminders",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.kind] })],
);

export const bookingPositions = pgTable(
  "booking_positions",
  {
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    qty: integer("qty").notNull(),
  },
  (t) => [primaryKey({ columns: [t.bookingId, t.role] })],
);

export const assignments = pgTable(
  "assignments",
  {
    id: id(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id),
    role: text("role").notNull(),
    hourlyRateCents: integer("hourly_rate_cents").notNull(),
    matchScore: integer("match_score").notNull().default(0),
    status: assignmentStatus("status").notNull().default("selectionne"),
    proposedAt: timestamp("proposed_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    withdrawalReason: text("withdrawal_reason"), // transmis à l'équipe Standby uniquement
    // heures revues à la baisse par l'exposant (motif), puis contestation éventuelle du commercial (motif)
    hoursAdjustedAt: timestamp("hours_adjusted_at", { withTimezone: true }),
    hoursAdjustmentNote: text("hours_adjustment_note"),
    hoursDisputeNote: text("hours_dispute_note"),
    // commission : leads qualifiés ou ventes HT retenus par l'entreprise à la validation, montant calculé à la facture
    qualifiedLeads: integer("qualified_leads"),
    salesCents: integer("sales_cents"),
    commissionCents: integer("commission_cents").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("assignments_booking_idx").on(t.bookingId),
    index("assignments_freelancer_idx").on(t.freelancerId),
  ],
);

export const timesheets = pgTable(
  "timesheets",
  {
    id: id(),
    assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    minutesDeclared: integer("minutes_declared").notNull(),
    minutesValidated: integer("minutes_validated"),
    status: timesheetStatus("status").notNull().default("declare"),
    comment: text("comment"),
  },
  (t) => [uniqueIndex("timesheets_assignment_day_idx").on(t.assignmentId, t.day)],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeChargeId: text("stripe_charge_id"),
    amountCents: integer("amount_cents").notNull(),
    status: paymentStatus("status").notNull().default("en_attente"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("payments_booking_idx").on(t.bookingId)],
);

export const payouts = pgTable(
  "payouts",
  {
    id: id(),
    assignmentId: uuid("assignment_id").notNull().unique().references(() => assignments.id),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id),
    amountCents: integer("amount_cents").notNull(), // net viré : HT + TVA éventuelle - commission
    grossCents: integer("gross_cents"), // HT de la prestation (ou de l'indemnité)
    commissionCents: integer("commission_cents").notNull().default(0),
    vatCents: integer("vat_cents").notNull().default(0),
    scheduledFor: date("scheduled_for").notNull(),
    stripeTransferId: text("stripe_transfer_id"),
    status: payoutStatus("status").notNull().default("planifie"),
    createdAt: createdAt(),
  },
  (t) => [index("payouts_freelancer_idx").on(t.freelancerId)],
);

export const invoices = pgTable("invoices", {
  id: id(),
  bookingId: uuid("booking_id").notNull().unique().references(() => bookings.id),
  number: text("number").notNull().unique(),
  lines: jsonb("lines").notNull(),
  subtotalCents: integer("subtotal_cents").notNull(),
  serviceFeeCents: integer("service_fee_cents").notNull(),
  totalHtCents: integer("total_ht_cents").notNull(),
  vatCents: integer("vat_cents").notNull(),
  totalTtcCents: integer("total_ttc_cents").notNull(),
  client: jsonb("client"), // raison sociale, SIRET, adresse et n° de TVA du client, figés à l'émission
  issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
});

// Autofactures : émises par Standby au nom et pour le compte du commercial (mandat de facturation), une par virement.
// Numérotation propre à chaque commercial ; coordonnées figées à l'émission.
export const freelancerInvoices = pgTable(
  "freelancer_invoices",
  {
    id: id(),
    payoutId: uuid("payout_id").notNull().unique().references(() => payouts.id),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id),
    number: text("number").notNull().unique(),
    kind: text("kind").notNull(), // mission | indemnite
    label: text("label").notNull(),
    detail: text("detail").notNull(),
    supplier: jsonb("supplier").notNull(),
    amountHtCents: integer("amount_ht_cents").notNull(),
    vatBps: integer("vat_bps").notNull(),
    vatCents: integer("vat_cents").notNull(),
    totalTtcCents: integer("total_ttc_cents").notNull(),
    commissionCents: integer("commission_cents").notNull(),
    netCents: integer("net_cents").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("freelancer_invoices_freelancer_idx").on(t.freelancerId)],
);

// Avoirs : annulent tout ou partie d'une facture ; remboursés si elle était réglée, déduits du prélèvement sinon
export const creditNotes = pgTable(
  "credit_notes",
  {
    id: id(),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
    number: text("number").notNull().unique(),
    reason: text("reason").notNull(),
    totalHtCents: integer("total_ht_cents").notNull(),
    vatCents: integer("vat_cents").notNull(),
    totalTtcCents: integer("total_ttc_cents").notNull(),
    refundStatus: refundStatus("refund_status").notNull().default("aucun"),
    stripeRefundId: text("stripe_refund_id"),
    refundError: text("refund_error"),
    createdBy: uuid("created_by"),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("credit_notes_invoice_idx").on(t.invoiceId)],
);

export const leadBatches = pgTable(
  "lead_batches",
  {
    id: id(),
    assignmentId: uuid("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    source: leadSource("source").notNull(),
    filename: text("filename"),
    mapping: jsonb("mapping"),
    missing: textArray("missing"),
    rowsCount: integer("rows_count").notNull().default(0),
    status: batchStatus("status").notNull().default("brouillon"),
    crmError: text("crm_error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("lead_batches_assignment_idx").on(t.assignmentId)],
);

export const leads = pgTable(
  "leads",
  {
    id: id(),
    batchId: uuid("batch_id").notNull().references(() => leadBatches.id, { onDelete: "cascade" }),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id, { onDelete: "cascade" }),
    data: jsonb("data").notNull(),
    completedByStandby: boolean("completed_by_standby").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("leads_booking_idx").on(t.bookingId), index("leads_batch_idx").on(t.batchId)],
);

export const businessCards = pgTable(
  "business_cards",
  {
    id: id(),
    batchId: uuid("batch_id").notNull().references(() => leadBatches.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    status: cardStatus("status").notNull().default("a_saisir"),
    ocr: jsonb("ocr"),
    leadId: uuid("lead_id").references(() => leads.id),
    createdAt: createdAt(),
  },
  (t) => [index("business_cards_batch_idx").on(t.batchId)],
);

export const favorites = pgTable(
  "favorites",
  {
    companyId: uuid("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.freelancerId] })],
);

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    bookingId: uuid("booking_id").notNull().references(() => bookings.id),
    freelancerId: uuid("freelancer_id").notNull().references(() => freelancers.id),
    companyId: uuid("company_id").notNull().references(() => companies.id),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    // accord de l'entreprise pour publier l'avis avec son nom ; sans accord, l'avis publié reste anonyme
    publicConsent: boolean("public_consent").notNull().default(false),
    // publié sur la page d'accueil par l'équipe Stand-By
    publishedAt: timestamp("published_at", { withTimezone: true }),
    publishedBy: uuid("published_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("reviews_booking_freelancer_idx").on(t.bookingId, t.freelancerId)],
);

export const pricingSettings = pgTable("pricing_settings", {
  id: id(),
  key: text("key").notNull(),
  value: integer("value").notNull(),
  effectiveFrom: timestamp("effective_from", { withTimezone: true }).notNull(),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});

export const contactMessages = pgTable("contact_messages", {
  id: id(),
  audience: text("audience").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  bookingRef: text("booking_ref"),
  message: text("message").notNull(),
  handled: boolean("handled").notNull().default(false),
  createdAt: createdAt(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)],
);

export const auditLog = pgTable("audit_log", {
  id: id(),
  actorId: uuid("actor_id"),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  data: jsonb("data"),
  at: timestamp("at", { withTimezone: true }).defaultNow().notNull(),
});
