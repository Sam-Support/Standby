import { Icon, IconChip, ROLE_ICONS, type IconName } from "@/components/icons";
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
/** Icône de chaque argument d'une offre, dans l'ordre des textes. */
const POINT_ICONS: Record<string, IconName[]> = {
  hotesse: ["shirt", "languages", "calendar"],
  traducteur: ["languages", "message", "inbox"],
  commercial: ["fileText", "inbox", "euro"],
  demonstrateur: ["presentation", "bag", "euro"],
  "consultant-rp": ["calendar", "target", "fileText"],
  "commercial-detache": ["clock", "target", "euro"],
};

const OFFERS = [
  ["hotesse", "accueil"],
  ["traducteur", "interprete"],
  ["commercial", "commercial"],
  ["demonstrateur", "demonstrateur"],
  ["consultant-rp", "rp"],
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
                <IconChip name={ROLE_ICONS[role]} color={ROLES[role].color} />
                <h2 id={`${anchor}-title`} className="disp">
                  {o.title}
                </h2>
              </div>
              <p className="muted">{o.lead}</p>
              <ul className="ticks">
                {o.points.map((point, i) => (
                  <li key={point}>
                    <i className="clay s" style={{ ["--c" as string]: ROLES[role].color }} aria-hidden="true">
                      <Icon name={POINT_ICONS[anchor]?.[i] ?? "check"} size={14} />
                    </i>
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
