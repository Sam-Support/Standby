import { COMPANY_STEP_ICONS, COMPANY_TICK_ICONS, FREELANCER_TICK_ICONS, Icon, IconChip, PROSPECT_TICK_ICONS } from "@/components/icons";
import { AutoEntrepriseCta } from "@/components/auto-entreprise-cta";
import Link from "@/components/link";
import { catalog } from "@/lib/i18n/messages/catalog";
import { EventCard } from "@/components/event-card";
import { LogoNotice } from "@/components/logo-notice";
import { publishedReviews } from "@/lib/services/reviews";
import { features } from "@/lib/i18n/messages/features";
import { getDb } from "@/db";
import { CostSimulator } from "@/components/cost-simulator";
import { EventCarousel } from "@/components/event-carousel";
import { ProfileCard } from "@/components/profile-card";
import { Scroller } from "@/components/scroller";
import { daysUntil } from "@/lib/format";
import { home } from "@/lib/i18n/messages/home";
import { getFmt, getMessages } from "@/lib/i18n/server";
import { featuredFreelancers, platformStats, upcomingEvents } from "@/lib/queries";
import { getPricing } from "@/lib/settings";

export const dynamic = "force-dynamic";

const STEP_COLORS = ["#4D58EE", "#FF8CB6", "#68D1A4"];


export default async function Home({ searchParams }: { searchParams: Promise<{ compte?: string }> }) {
  const { compte } = await searchParams;
  const db = await getDb();
  const events = await upcomingEvents(db, { limit: 6 });
  // bande qui défile (flèches ‹ ›) : une douzaine de salons à venir
  const salons = (await upcomingEvents(db, { kind: "salon", limit: 12 })).filter((e) => daysUntil(e.startsOn) >= 0);
  const stats = await platformStats(db);
  const pricing = await getPricing(db);
  // profils mis à l'honneur par l'équipe, avec l'accord de chaque indépendant
  const top = await featuredFreelancers(db, { limit: 12 });
  const reviews = await publishedReviews(db);
  const t = await getMessages(home);
  const x = await getMessages(features);
  const cat = await getMessages(catalog);
  const f = await getFmt();

  return (
    <>
      {compte === "supprime" && <p className="note ok">{t.deleted}</p>}
      <section className="hero">
        <div className="hero-copy">
          <span className="clay s lab hero-kicker">
            <IconChip name="presentation" color="#68D1A4" size={22} round />
            {t.kicker}
          </span>
          <h1 className="disp">
            {t.h1.before}{" "}
            <span className="clay hl" style={{ ["--c" as string]: "#FFCD4A" }}>
              {t.h1.highlight}
            </span>{" "}
            {t.h1.after}
          </h1>
          <p className="hero-lead">
            <b className="hero-lead-title">{t.leadTitle}</b> {t.lead}
          </p>
          <div className="hero-cta">
            <Link className="clay btn" href="/reserver/nouveau" prefetch={false}>
              {t.ctaBook}
            </Link>
            <Link className="clay btn butter" href="/inscription/commercial">
              {t.ctaFreelancer}
            </Link>
          </div>
          <a className="hero-more" href="#simulateur">
            {t.ctaEstimate} <span aria-hidden="true">↓</span>
          </a>
          <dl className="hero-stats">
            <div>
              <dt className="muted small">{t.statProfiles}</dt>
              <dd className="disp">{stats.freelancers.toLocaleString(f.locale)}</dd>
            </div>
            <div>
              <dt className="muted small">{t.statEvents}</dt>
              <dd className="disp">{events.length}</dd>
            </div>
            {stats.ratingX10 > 0 && (
              <div>
                <dt className="muted small">{t.statRating}</dt>
                <dd className="disp">{f.rating(stats.ratingX10)}/5</dd>
              </div>
            )}
          </dl>
          {stats.verifiedOn && <p className="muted" style={{ fontSize: 12 }}>{t.verified(f.longDate(stats.verifiedOn))}</p>}
        </div>
        {/* sur mobile, le carrousel laisse la place à l'agenda plus bas */}
        <div className="hero-side">
          <EventCarousel events={events} />
        </div>
      </section>

      <section className="section" aria-labelledby="steps-title">
        <div className="section-head">
          <div>
            <span className="lab">{t.eyebrows.how}</span>
            <h2 className="big" id="steps-title">{t.stepsTitle}</h2>
          </div>
          <p className="muted">{t.stepsLead}</p>
        </div>
        <ol className="steps">
          {t.steps.map(([title, d], i) => (
            <li key={title} className="clay step">
              <span className="clay s disp num" style={{ ["--c" as string]: STEP_COLORS[i] }} aria-hidden="true">
                <Icon name={COMPANY_STEP_ICONS[i]} size={24} />
              </span>
              <div>
                <h3>{title}</h3>
                <p className="muted">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="section" id="simulateur" aria-labelledby="sim-title">
        <div className="section-head">
          <div>
            <span className="lab">{t.eyebrows.simulator}</span>
            <h2 className="big" id="sim-title">{t.simulator.title}</h2>
          </div>
          <p className="muted">{t.simulator.lead}</p>
        </div>
        <CostSimulator floors={pricing.floors} serviceFeeBps={pricing.serviceFeeBps} vatBps={pricing.vatBps} />
      </section>

      <section className="section" aria-labelledby="prospection-title">
        <article className="clay prospect">
          <div>
            <span className="lab">{x.landing.eyebrow}</span>
            <h2 className="big" id="prospection-title">{x.landing.title}</h2>
            <p className="muted">{x.landing.lead}</p>
            <Link className="clay btn" href="/reserver/nouveau?formule=prospection" prefetch={false}>
              {x.landing.cta}
            </Link>
          </div>
          <ul className="ticks">
            {x.landing.ticks.map((tick, i) => (
              <li key={tick}>
                <i className="clay s" style={{ ["--c" as string]: "#FF9F55" }} aria-hidden="true">
                  <Icon name={PROSPECT_TICK_ICONS[i] ?? "check"} size={14} />
                </i>
                {tick}
              </li>
            ))}
          </ul>
        </article>
      </section>

      <section className="section" aria-labelledby="agenda-title">
        <div className="section-head">
          <div>
            <span className="lab">{t.eyebrows.agenda}</span>
            <h2 className="big" id="agenda-title">{t.nextTitle}</h2>
          </div>
          <p className="muted">{t.nextLead}</p>
        </div>
        {salons.length > 0 ? (
          <Scroller label={t.nextTitle}>
            {salons.map((e) => (
              <EventCard key={e.id} e={e} />
            ))}
          </Scroller>
        ) : (
          <p className="muted">{t.soon}</p>
        )}
        <div>
          <Link className="clay s btn sm ghost" href="/evenements">
            {cat.events.seeAll}
          </Link>
        </div>
        <LogoNotice />
      </section>

      {/* profils choisis dans /admin/inscrits, avec l'accord de l'indépendant ; rien tant qu'aucun n'est publié */}
      {top.length > 0 && (
        <section className="section" aria-labelledby="top-title">
          <div className="section-head">
            <div>
              <span className="lab">{t.eyebrows.top}</span>
              <h2 className="big" id="top-title">{t.top.title}</h2>
            </div>
            <p className="muted">{t.top.lead}</p>
          </div>
          <Scroller label={t.top.title} single>
            {top.map((p) => (
              <ProfileCard key={p.id} p={p} />
            ))}
          </Scroller>
          <div>
            <Link className="clay s btn sm ghost" href="/profils">
              {t.top.seeMore}
            </Link>
          </div>
        </section>
      )}

      {/* avis choisis dans /admin/avis ; la société n'est nommée qu'avec son accord */}
      {reviews.length > 0 && (
        <section className="section" aria-labelledby="reviews-title">
          <div className="section-head">
            <div>
              <span className="lab">{x.reviews.eyebrow}</span>
              <h2 className="big" id="reviews-title">{x.reviews.title}</h2>
            </div>
            <p className="muted">{x.reviews.lead}</p>
          </div>
          <div className="quotes">
            {reviews.map((r) => (
              <figure key={r.id} className="clay quote">
                <span className="stars" role="img" aria-label={x.reviews.stars(r.rating)}>
                  {"★".repeat(r.rating)}
                  {"☆".repeat(5 - r.rating)}
                </span>
                <blockquote>{r.comment}</blockquote>
                <figcaption className="small">
                  <b>{r.company ?? [x.reviews.exhibitor, r.sector].filter(Boolean).join(" · ")}</b>
                  {r.event && <span className="muted"> · {r.event}</span>}
                  <br />
                  <span className="muted">{x.reviews.about(r.freelancer)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="section" aria-label={t.eyebrows.who}>
        <span className="lab">{t.eyebrows.who}</span>
        <div className="audiences">
          <article className="clay audience">
            <span className="lab">
              <Icon name="building" size={16} />
              {t.companies.label}
            </span>
            <h3 className="disp">{t.companies.title}</h3>
            <ul className="ticks">
              {t.companies.ticks({ fee: f.percent(pricing.serviceFeeBps), freeDays: pricing.cancellation.freeDays }).map((tick, i) => (
                <li key={tick}>
                  <i className="clay s" aria-hidden="true">
                    <Icon name={COMPANY_TICK_ICONS[i] ?? "check"} size={14} />
                  </i>
                  {tick}
                </li>
              ))}
            </ul>
            <Link className="clay btn" href="/inscription/entreprise">
              {t.companies.cta}
            </Link>
          </article>
          <article className="clay audience" style={{ ["--c" as string]: "#F3EBD4" }}>
            <span className="lab">
              <Icon name="user" size={16} />
              {t.freelancers.label}
            </span>
            <h3 className="disp">{t.freelancers.title}</h3>
            <ul className="ticks">
              {t.freelancers
                .ticks({ floor: f.hourly(pricing.floors.commercial), commission: pricing.freelancerCommissionBps > 0 ? f.percent(pricing.freelancerCommissionBps) : null })
                .map((tick, i) => (
                <li key={tick}>
                  <i className="clay s" style={{ ["--c" as string]: "#1C8755" }} aria-hidden="true">
                    <Icon name={FREELANCER_TICK_ICONS[i] ?? "check"} size={14} />
                  </i>
                  {tick}
                </li>
              ))}
            </ul>
            <Link className="clay btn butter" href="/inscription/commercial">
              {t.freelancers.cta}
            </Link>
            <AutoEntrepriseCta />
          </article>
        </div>
      </section>
    </>
  );
}
