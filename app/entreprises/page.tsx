import { COMPANY_STEP_ICONS, COMPANY_TICK_ICONS } from "@/components/icons";
import { getDb } from "@/db";
import { AudiencePage } from "@/components/audience-page";
import { getCurrentUser } from "@/lib/auth/session";
import { catalog } from "@/lib/i18n/messages/catalog";
import { home } from "@/lib/i18n/messages/home";
import { getFmt, getMessages } from "@/lib/i18n/server";
import { getPricing } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = (await getMessages(catalog)).companies;
  return { title: t.meta, description: t.metaDescription };
}

/** Rubrique « Entreprises » du menu pour un visiteur : présentation, connexion et création du compte entreprise. */
export default async function Page() {
  const user = await getCurrentUser();
  const pricing = await getPricing(await getDb());
  const t = (await getMessages(catalog)).companies;
  const h = await getMessages(home);
  const f = await getFmt();
  return (
    <AudiencePage
      stepIcons={COMPANY_STEP_ICONS}
      tickIcons={COMPANY_TICK_ICONS}
      label={t.label}
      title={t.title}
      lead={t.lead}
      steps={t.steps}
      ticks={h.companies.ticks({ fee: f.percent(pricing.serviceFeeBps), freeDays: pricing.cancellation.freeDays })}
      tickColor="#4D58EE"
      actions={
        user?.role === "exposant"
          ? [{ href: "/entreprise", label: t.mySpace, primary: true }]
          : [
              { href: "/inscription/entreprise", label: t.signup, primary: true },
              { href: "/connexion?next=/entreprise", label: t.login },
            ]
      }
      links={[
        { href: "/evenements", label: t.calendar },
        { href: "/offres", label: t.offers },
      ]}
    />
  );
}
