import Link from "@/components/link";
import { databaseUrl, getDb } from "@/db";
import { ActionForm, Submit } from "@/components/action-form";
import { PageHead } from "@/components/ui";
import { BOOKING_STATUS_LABELS } from "@/lib/domain";
import { euros, percent } from "@/lib/format";
import { stripeEnabled } from "@/lib/integrations/stripe";
import { hubspotEnabled } from "@/lib/integrations/hubspot";
import { manualPayments } from "@/lib/payment-mode";
import { ocrEnabled } from "@/lib/integrations/ocr";
import { supabaseEnabled } from "@/lib/integrations/supabase";
import { dashboardStats } from "@/lib/services/admin";
import { getPricing } from "@/lib/settings";
import { runJobsAction } from "./actions";
import { requireAdmin } from "@/lib/auth/session";

export const metadata = { title: "Administration" };

export default async function Page() {
  await requireAdmin(); // le layout ne suffit pas : une navigation côté client ne le réexécute pas
  const db = await getDb();
  const st = await dashboardStats(db);
  const pricing = await getPricing(db);
  const kpi = (label: string, value: string | number, href?: string, warn = false) => {
    const inner = (
      <>
        <span className="lab">{label}</span>
        <b style={warn ? { color: "#8a5200" } : undefined}>{value}</b>
      </>
    );
    return href ? (
      <Link key={label} className="clay kpi" href={href}>
        {inner}
      </Link>
    ) : (
      <div key={label} className="clay kpi">
        {inner}
      </div>
    );
  };
  const services: [string, boolean][] = [
    ["Base et authentification Supabase", supabaseEnabled() || Boolean(databaseUrl())],
    ["Paiements Stripe Connect", stripeEnabled() && !manualPayments()],
    [
      manualPayments() && !process.env.SUPPORT_EMAIL
        ? "Paiement manuel : SUPPORT_EMAIL manquant, l’équipe ne reçoit aucun e-mail d’étape"
        : "Paiement manuel (contrats et virements par l’équipe, e-mails d’étape à SUPPORT_EMAIL)",
      manualPayments() && Boolean(process.env.SUPPORT_EMAIL),
    ],
    ["E-mails Resend", Boolean(process.env.RESEND_API_KEY)],
    ["HubSpot", hubspotEnabled()],
    ["Lecture des cartes (Claude)", ocrEnabled()],
  ];

  return (
    <>
      <PageHead
        label="Administration"
        title="Tableau de bord"
        actions={
          <ActionForm action={runJobsAction}>
            <Submit className="clay s btn sm ghost" pending="Exécution…">Lancer les tâches planifiées</Submit>
          </ActionForm>
        }
      >
        Activité de la plateforme, commissions perçues et files de traitement.
      </PageHead>
      <div className="inline" style={{ gap: 18 }}>
        {kpi("CA HT du mois (net des avoirs)", euros(st.monthHt), "/admin/finances")}
        {kpi("Commissions du mois (nettes)", euros(st.monthFees), "/admin/finances")}
        {kpi("Commissions cumulées (nettes)", euros(st.totalFees), "/admin/finances")}
        {kpi("Frais de service en vigueur", percent(pricing.serviceFeeBps), "/admin/tarification")}
      </div>
      <div className="inline" style={{ gap: 18 }}>
        {kpi("Profils à vérifier", st.inReview, "/admin/inscrits", st.inReview > 0)}
        {kpi("Cartes à saisir", st.cardsToTranscribe, "/admin/cartes", st.cardsToTranscribe > 0)}
        {kpi("Paiements en échec", st.failedPayments, "/admin/finances", st.failedPayments > 0)}
        {kpi("Messages non traités", st.unreadMessages, "/admin/messages", st.unreadMessages > 0)}
        {kpi("Salons proposés à valider", st.pendingProposals, "/admin/salons/propositions", st.pendingProposals > 0)}
      </div>
      <div className="inline" style={{ gap: 18 }}>
        {kpi("Heures contestées à arbitrer", st.disputedHours, "/admin/reservations?statut=heures_a_valider", st.disputedHours > 0)}
        {kpi("Réservations à venir incomplètes", st.unfilledBookings, "/admin/reservations?statut=partielle", st.unfilledBookings > 0)}
        {kpi("Remboursements en échec", st.failedRefunds, "/admin/finances", st.failedRefunds > 0)}
      </div>
      <div className="grid2">
        <section className="clay panel">
          <h2>Réservations par statut</h2>
          {Object.entries(BOOKING_STATUS_LABELS).map(([k, v]) => (
            <div key={k} className="dev">
              <Link href={`/admin/reservations?statut=${k}`}>{v.label} ({k.replace(/_/g, " ")})</Link>
              <b>{st.byStatus[k] ?? 0}</b>
            </div>
          ))}
        </section>
        <section className="clay panel">
          <h2>Plateforme</h2>
          <div className="dev"><span>Entreprises inscrites</span><b>{st.companies}</b></div>
          <div className="dev"><span>Profils validés</span><b>{st.validFreelancers}</b></div>
          <div className="dev"><span>Événements à venir publiés</span><b>{st.upcomingEvents}</b></div>
          <div className="dev"><span>Virements programmés</span><b>{st.pendingPayouts} · {euros(st.pendingPayoutsCents)}</b></div>
          <h3 className="stitle" style={{ marginTop: 8 }}>Services connectés</h3>
          {services.map(([label, on]) => (
            <div key={label} className="dev">
              <span>{label}</span>
              <span className={`st ${on ? "ok" : "warn"}`}>{on ? "configuré" : "mode local / simulé"}</span>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
