import { FREELANCER_STEP_ICONS, FREELANCER_TICK_ICONS } from "@/components/icons";
import { getDb } from "@/db";
import { AudiencePage } from "@/components/audience-page";
import { AutoEntrepriseCta } from "@/components/auto-entreprise-cta";
import { getCurrentUser } from "@/lib/auth/session";
import { catalog } from "@/lib/i18n/messages/catalog";
import { home } from "@/lib/i18n/messages/home";
import { getFmt, getMessages } from "@/lib/i18n/server";
import { getPricing } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = (await getMessages(catalog)).freelancers;
  return { title: t.meta, description: t.metaDescription };
}

/** Rubrique « Indépendants » du menu pour un visiteur : présentation, connexion et création du profil. */
export default async function Page() {
  const user = await getCurrentUser();
  const pricing = await getPricing(await getDb());
  const t = (await getMessages(catalog)).freelancers;
  const h = await getMessages(home);
  const f = await getFmt();
  return (
    <AudiencePage
      stepIcons={FREELANCER_STEP_ICONS}
      tickIcons={FREELANCER_TICK_ICONS}
      label={t.label}
      title={t.title}
      lead={t.lead}
      steps={t.steps}
      ticks={h.freelancers.ticks({
        floor: f.hourly(pricing.floors.commercial),
        commission: pricing.freelancerCommissionBps > 0 ? f.percent(pricing.freelancerCommissionBps) : null,
      })}
      tickColor="#1C8755"
      howTitle={t.how}
      note={user?.role === "commercial" ? undefined : <AutoEntrepriseCta variant="note" />}
      actions={
        user?.role === "commercial"
          ? [{ href: "/commercial", label: t.mySpace, primary: true }]
          : [
              { href: "/inscription/commercial", label: t.signup, primary: true },
              { href: "/connexion?next=/commercial", label: t.login },
            ]
      }
    />
  );
}
