import { Icon, type IconName } from "@/components/icons";
import Link from "@/components/link";
import { PageHead } from "@/components/ui";
import { home } from "@/lib/i18n/messages/home";
import { getMessages } from "@/lib/i18n/server";

const STEP_COLORS = ["#4D58EE", "#FF8CB6", "#68D1A4"];

/**
 * Page de présentation d'un public (Entreprises, Indépendants) : promesse, boutons de connexion ou de création de
 * compte (ou accès à l'espace si la personne est déjà connectée), trois étapes et arguments chiffrés.
 */
export async function AudiencePage({
  label,
  title,
  lead,
  steps,
  stepIcons,
  ticks,
  tickIcons,
  tickColor,
  actions,
  note,
  howTitle,
  links,
}: {
  label: string;
  title: string;
  lead: string;
  steps: readonly (readonly string[])[];
  /** une icône par étape (même ordre) */
  stepIcons?: IconName[];
  /** une icône par argument (même ordre) */
  tickIcons?: IconName[];
  ticks: string[];
  tickColor: string;
  actions: { href: string; label: string; primary?: boolean }[];
  /** encadré affiché sous les boutons */
  note?: React.ReactNode;
  /** titre de la section des étapes (par défaut : « Comment ça marche pour les entreprises ») */
  howTitle?: string;
  links?: { href: string; label: string }[];
}) {
  const h = await getMessages(home);
  return (
    <>
      <PageHead label={label} title={title}>
        {lead}
      </PageHead>
      <div className="inline">
        {actions.map((a) => (
          <Link key={a.href} className={a.primary ? "clay btn" : "clay btn ghost"} href={a.href}>
            {a.label}
          </Link>
        ))}
      </div>
      {note}
      <section className="section" aria-labelledby="audience-steps">
        <h2 className="ptitle" id="audience-steps">
          {howTitle ?? h.eyebrows.how}
        </h2>
        <ol className="steps">
          {steps.map(([stepTitle, text], i) => (
            <li key={stepTitle} className="clay step">
              <span className="clay s disp num" style={{ ["--c" as string]: STEP_COLORS[i] }} aria-hidden="true">
                {stepIcons?.[i] ? <Icon name={stepIcons[i]} size={24} /> : i + 1}
              </span>
              <div>
                <h3>{stepTitle}</h3>
                <p className="muted">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="clay panel">
        <ul className="ticks">
          {ticks.map((tick, i) => (
            <li key={tick}>
              <i className="clay s" style={{ ["--c" as string]: tickColor }} aria-hidden="true">
                <Icon name={tickIcons?.[i] ?? "check"} size={14} />
              </i>
              {tick}
            </li>
          ))}
        </ul>
        {links && links.length > 0 && (
          <div className="inline">
            {links.map((l) => (
              <Link key={l.href} className="clay s btn sm ghost" href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
