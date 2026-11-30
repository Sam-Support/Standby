import Link from "@/components/link";
import { getDb } from "@/db";
import { PageHead } from "@/components/ui";
import { ROLES, type RoleKey } from "@/lib/domain";
import { catalog } from "@/lib/i18n/messages/catalog";
import { getFmt, getMessages } from "@/lib/i18n/server";
import { getPricing } from "@/lib/settings";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = (await getMessages(catalog)).offers;
  return { title: t.meta, description: t.metaDescription };
}

/** Une section par offre du menu « Nos offres » (ancres utilisées par le menu déroulant). */
const OFFERS = [
  ["hotesse", "accueil"],
  ["traducteur", "interprete"],
  ["commercial", "commercial"],
  ["demonstrateur", "demonstrateur"],
  ["commercial-detache", "prospecteur"],
] as const satisfies readonly (readonly [string, RoleKey])[];

export default async function Page() {
  const pricing = await getPricing(await getDb());
  const t = (await getMessages(catalog)).offers;
  const f = await getFmt();
  return (
    <>
      <PageHead label={t.label} title={t.title}>
        {t.lead}
      </PageHead>
      <div className="offers">
        {OFFERS.map(([anchor, role]) => {
          const o = t.items[anchor];
          const detached = anchor === "commercial-detache";
          return (
            <section key={anchor} id={anchor} className="clay offer" aria-labelledby={`${anchor}-title`}>
              <div className="offer-head">
                <span className="ball" style={{ background: ROLES[role].color, width: 14, height: 14 }} aria-hidden="true"></span>
                <h2 id={`${anchor}-title`} className="disp">
                  {o.title}
                </h2>
              </div>
              <p className="muted">{o.lead}</p>
              <ul className="ticks">
                {o.points.map((point) => (
                  <li key={point}>
                    <i className="clay s" style={{ ["--c" as string]: ROLES[role].color }} aria-hidden="true"></i>
                    {point}
                  </li>
                ))}
              </ul>
              <div className="row-between offer-foot">
                <b>{t.from(f.hourly(pricing.floors[role]))}</b>
                <Link className="clay s btn sm" href={detached ? "/reserver/nouveau?formule=prospection" : "/reserver/nouveau"} prefetch={false}>
                  {detached ? t.bookDetached : t.book}
                </Link>
              </div>
            </section>
          );
        })}
      </div>
      <section className="clay panel">
        <h2>{t.others}</h2>
        <p className="muted">{t.othersLead}</p>
      </section>
      <p className="muted small">{t.fee(f.percent(pricing.serviceFeeBps))}</p>
    </>
  );
}
