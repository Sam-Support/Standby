import { Icon, IconChip, type IconName } from "@/components/icons";
import Link from "@/components/link";
import { Avatar, PageHead } from "@/components/ui";
import { about, UNIMEV_SOURCE_URL } from "@/lib/i18n/messages/about";
import { getMessages } from "@/lib/i18n/server";

export async function generateMetadata() {
  const t = await getMessages(about);
  return { title: t.meta, description: t.metaDescription };
}

// gagner du temps, maîtriser les coûts, gagner en efficacité, découvrir de nouveaux talents
const BENEFITS: { icon: IconName; color: string }[] = [
  { icon: "clock", color: "#4D58EE" },
  { icon: "euro", color: "#1C8755" },
  { icon: "target", color: "#FF9F55" },
  { icon: "star", color: "#FF8CB6" },
];
const FOUNDER_COLORS = ["#4D58EE", "#1C8755"];
// photos des fondateurs, dans l'ordre de t.team.founders (Samuel, Julien)
const FOUNDER_PHOTOS = ["/equipe/samuel.webp", "/equipe/julien.webp"];

/** « À propos » : l'histoire de Stand-By, le marché des salons, le concept et ses fondateurs (texte de l'associé). */
export default async function Page() {
  const t = await getMessages(about);
  return (
    <>
      <PageHead label={t.label} title={t.title}>
        {t.lead}
      </PageHead>
      <div className="about">
        <section className="clay panel" aria-labelledby="about-who">
          <h2 className="about-h" id="about-who">
            <IconChip name="presentation" color="#4D58EE" size={40} />
            {t.who.title}
          </h2>
          {t.who.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>

        <section className="clay panel" aria-labelledby="about-market">
          <h2 className="about-h" id="about-market">
            <IconChip name="chart" color="#FF9F55" size={40} />
            {t.market.title}
          </h2>
          <p>{t.market.body}</p>
          <div className="about-stats">
            {t.market.stats.map(([value, label]) => (
              <p key={value} className="sunk about-stat">
                <b>{value}</b>
                <span>{label}</span>
              </p>
            ))}
            <p className="lab about-stats-label">{t.market.statsLabel}</p>
          </div>
          <p>{t.market.context}</p>
          <p className="small muted">
            {t.market.source}{" "}
            <a href={UNIMEV_SOURCE_URL} target="_blank" rel="noopener noreferrer">
              {t.market.sourceLink}
            </a>
          </p>
        </section>

        <section className="clay panel" aria-labelledby="about-concept">
          <h2 className="about-h" id="about-concept">
            <IconChip name="users" color="#B39BFF" size={40} />
            {t.concept.title}
          </h2>
          {t.concept.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <p>
            <b>{t.concept.intro}</b>
          </p>
          <ul className="about-benefits">
            {t.concept.benefits.map(([title, text], i) => (
              <li key={title} className="sunk">
                <IconChip name={BENEFITS[i]?.icon ?? "check"} color={BENEFITS[i]?.color} size={36} round />
                <div>
                  <h3>{title}</h3>
                  <p className="muted">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="clay panel" aria-labelledby="about-team">
          <h2 className="about-h" id="about-team">
            <IconChip name="briefcase" color="#1C8755" size={40} />
            {t.team.title}
          </h2>
          <ul className="founders">
            {t.team.founders.map((name, i) => (
              <li key={name}>
                <Avatar first={name} last="" color={FOUNDER_COLORS[i] ?? "#4D58EE"} size={72} photoUrl={FOUNDER_PHOTOS[i]} />
                {name}
              </li>
            ))}
          </ul>
          {t.team.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>

        <section className="clay panel about-goal" aria-labelledby="about-goal">
          <h2 className="about-h" id="about-goal">
            <IconChip name="flag" color="#FF8CB6" size={40} />
            {t.goal}
          </h2>
          <p className="muted">{t.tagline}</p>
          <div className="inline">
            <Link className="clay btn" href="/reserver/nouveau" prefetch={false}>
              {t.book}
            </Link>
            <Link className="clay btn ghost" href="/independants">
              {t.freelancer}
            </Link>
            <Link className="clay btn ghost" href="/contact">
              <Icon name="mail" size={16} />
              {t.contact}
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
