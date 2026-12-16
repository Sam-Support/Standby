import { IconChip, type IconName } from "@/components/icons";
import { ExternalLink } from "@/components/external-link";
import Link from "@/components/link";
import { Fragment } from "react";

/**
 * Mise en forme légère pour les textes légaux :
 * [à compléter] → surligné, **gras**, {lien|/chemin} → lien interne, {lien|https://…} → autre site (nouvel onglet).
 */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]|\*\*[^*]+\*\*|\{[^}|]+\|[^}]+\})/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("[") && p.endsWith("]")) return <span key={i} className="todo">{p}</span>;
        if (p.startsWith("**")) return <b key={i}>{p.slice(2, -2)}</b>;
        if (p.startsWith("{")) {
          const [label, href] = p.slice(1, -1).split("|");
          if (href.startsWith("https://"))
            return (
              <ExternalLink key={i} href={href}>
                {label}
              </ExternalLink>
            );
          return (
            <Link key={i} href={href}>
              {label}
            </Link>
          );
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

export type DocSection = { title: string; body: (string | string[])[] };

export function DocBody({ sections }: { sections: DocSection[] }) {
  return (
    <>
      {sections.map((sec, i) => (
        <Fragment key={sec.title}>
          <h2 id={`s${i + 1}`}>
            {i + 1}. {sec.title}
          </h2>
          {sec.body.map((b, j) =>
            Array.isArray(b) ? (
              <ul key={j}>
                {b.map((li) => (
                  <li key={li}>
                    <Rich text={li} />
                  </li>
                ))}
              </ul>
            ) : (
              <p key={j}>
                <Rich text={b} />
              </p>
            ),
          )}
        </Fragment>
      ))}
    </>
  );
}

export function Toc({ titles, label = "Sommaire" }: { titles: string[]; label?: string }) {
  return (
    <nav className="clay toc" aria-label={label}>
      <span className="lab">{label}</span>
      {titles.map((t, i) => (
        <a key={t} href={`#s${i + 1}`}>
          <b>{i + 1}</b>
          {t}
        </a>
      ))}
    </nav>
  );
}

/** Page de texte légal ; « notice » signale une traduction (seule la version française fait foi). */
export function DocPage({
  label,
  tocLabel,
  notice,
  title,
  intro,
  sections,
  icon,
}: {
  label: string;
  tocLabel: string;
  notice?: string;
  title: string;
  intro: string;
  sections: DocSection[];
  icon?: IconName;
}) {
  return (
    <>
      <div className="head">
        <div>
          <span className="lab">{label}</span>
          <h1 className="doc-title">
            {icon && <IconChip name={icon} />}
            {title}
          </h1>
          <p>
            <Rich text={intro} />
          </p>
        </div>
      </div>
      {notice && <p className="note">{notice}</p>}
      <div className="doc">
        <Toc titles={sections.map((s) => s.title)} label={tocLabel} />
        <article className="clay prose">
          <DocBody sections={sections} />
        </article>
      </div>
    </>
  );
}
