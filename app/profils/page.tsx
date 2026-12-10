import Link from "@/components/link";
import { getDb } from "@/db";
import { ProfileCard } from "@/components/profile-card";
import { PageHead } from "@/components/ui";
import { catalog } from "@/lib/i18n/messages/catalog";
import { getMessages } from "@/lib/i18n/server";
import { featuredFreelancers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = (await getMessages(catalog)).profiles;
  return { title: t.meta, description: t.metaDescription };
}

/**
 * « Voir d'autres profils vérifiés » : les profils mis à l'honneur par l'équipe dont l'indépendant a donné son
 * accord (featuredFreelancers). Page publique : prénom et initiale du nom, jamais de coordonnées.
 */
export default async function Page() {
  const profiles = await featuredFreelancers(await getDb());
  const t = (await getMessages(catalog)).profiles;
  return (
    <>
      <PageHead label={t.label} title={t.title}>
        {t.lead}
      </PageHead>
      {profiles.length === 0 ? (
        <p className="muted">{t.empty}</p>
      ) : (
        <div className="stack" style={{ gap: 20 }}>
          {profiles.map((p) => (
            <ProfileCard key={p.id} p={p} headingLevel={2} />
          ))}
        </div>
      )}
      <p className="muted small">{t.privacy}</p>
      <section className="clay panel" aria-labelledby="profils-cta">
        <h2 id="profils-cta">{t.cta}</h2>
        <p className="muted">{t.ctaLead}</p>
        <div>
          <Link className="clay btn" href="/reserver/nouveau" prefetch={false}>
            {t.cta}
          </Link>
        </div>
      </section>
    </>
  );
}
