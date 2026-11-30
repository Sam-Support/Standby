import Link from "@/components/link";
import { getDb } from "@/db";
import { EventCard } from "@/components/event-card";
import { LogoNotice } from "@/components/logo-notice";
import { PageHead } from "@/components/ui";
import { localizePath } from "@/lib/i18n/config";
import { catalog } from "@/lib/i18n/messages/catalog";
import { getFmt, getLang, getMessages } from "@/lib/i18n/server";
import { upcomingEvents } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const t = (await getMessages(catalog)).events;
  return { title: t.meta, description: t.metaDescription };
}

const PER_PAGE = 24;
const plain = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Calendrier public des salons et foires : filtres sans JavaScript (formulaire GET), 24 par page. */
export default async function Page({ searchParams }: { searchParams: Promise<{ type?: string; ville?: string; mois?: string; q?: string; page?: string }> }) {
  const sp = await searchParams;
  const db = await getDb();
  const all = await upcomingEvents(db, { limit: 1000 });
  const t = (await getMessages(catalog)).events;
  const f = await getFmt();
  const lang = await getLang();

  const type = sp.type === "salon" || sp.type === "foire" ? sp.type : "tous";
  const cities = [...new Set(all.map((e) => e.city))].sort((a, b) => a.localeCompare(b, "fr"));
  const months = [...new Set(all.map((e) => e.startsOn.slice(0, 7)))].sort();
  const city = sp.ville && cities.includes(sp.ville) ? sp.ville : "";
  const month = sp.mois && months.includes(sp.mois) ? sp.mois : "";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const filtered = all.filter(
    (e) =>
      (type === "tous" || e.kind === type) &&
      (!city || e.city === city) &&
      (!month || (e.startsOn.slice(0, 7) <= month && e.endsOn.slice(0, 7) >= month)) &&
      (!q || plain(`${e.name} ${e.city} ${e.venue ?? ""} ${e.sector} ${e.specialty ?? ""}`).includes(plain(q))),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const shown = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const link = (p: number) => {
    const params = new URLSearchParams();
    if (type !== "tous") params.set("type", type);
    if (city) params.set("ville", city);
    if (month) params.set("mois", month);
    if (q) params.set("q", q);
    if (p > 1) params.set("page", String(p));
    const query = params.toString();
    return `/evenements${query ? `?${query}` : ""}`;
  };
  const monthName = new Intl.DateTimeFormat(f.locale, { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <PageHead label={t.label} title={t.title}>
        {t.lead}
      </PageHead>
      <form className="clay panel" method="get" action={localizePath("/evenements", lang)} role="search" aria-label={t.filters}>
        <div className="fgrid">
          <label className="field">
            {t.type}
            <select className="input" name="type" defaultValue={type}>
              <option value="tous">{t.types.tous}</option>
              <option value="salon">{t.types.salon}</option>
              <option value="foire">{t.types.foire}</option>
            </select>
          </label>
          <label className="field">
            {t.city}
            <select className="input" name="ville" defaultValue={city}>
              <option value="">{t.allCities}</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.month}
            <select className="input" name="mois" defaultValue={month}>
              <option value="">{t.allMonths}</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthName.format(new Date(`${m}-01T12:00:00Z`))}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.search}
            <input className="input" type="search" name="q" defaultValue={q} placeholder={t.searchPlaceholder} maxLength={80} />
          </label>
        </div>
        <div className="inline">
          <button className="clay s btn sm" type="submit">
            {t.apply}
          </button>
          <Link className="small" href="/evenements">
            {t.reset}
          </Link>
        </div>
      </form>

      <p className="muted">{t.count(filtered.length)}</p>
      {shown.length > 0 ? (
        <div className="salons">
          {shown.map((e) => (
            <EventCard key={e.id} e={e} />
          ))}
        </div>
      ) : (
        <p className="muted">{t.none}</p>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label={t.pagination}>
          {page > 1 && (
            <Link className="clay s btn xs ghost" href={link(page - 1)}>
              ← {t.previous}
            </Link>
          )}
          <span className="muted small">{t.page(page, pages)}</span>
          {page < pages && (
            <Link className="clay s btn xs ghost" href={link(page + 1)}>
              {t.next} →
            </Link>
          )}
        </nav>
      )}
      <p className="small">
        {t.missing} <Link href="/entreprise/evenements/proposer">{t.propose}</Link>
      </p>
      <LogoNotice />
    </>
  );
}
