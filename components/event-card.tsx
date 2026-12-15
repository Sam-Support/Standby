import { Icon } from "@/components/icons";
import Link from "@/components/link";
import { EventArt } from "@/components/event-art";
import { daysUntil, eventDayCount } from "@/lib/format";
import { catalog } from "@/lib/i18n/messages/catalog";
import { domainLabels } from "@/lib/i18n/messages/domain";
import { home } from "@/lib/i18n/messages/home";
import { getFmt, getMessages } from "@/lib/i18n/server";
import type { EventCard as EventCardData } from "@/lib/queries";

/** Carte d'un salon ou d'une foire (accueil, page Événements) : logo ou nom sur sa couleur, dates, lien de réservation. */
export async function EventCard({ e }: { e: EventCardData }) {
  const t = await getMessages(home);
  const c = (await getMessages(catalog)).events;
  const f = await getFmt();
  const dl = domainLabels(f.lang);
  const inDays = daysUntil(e.startsOn);
  return (
    <article className="clay salon">
      <EventArt logoUrl={e.logoUrl} name={e.name} color={e.color} ratio="26/10" />
      <div className="salon-body">
        <div className="row-between">
          <span className="pill">{e.kind === "foire" ? c.kinds.foire : c.kinds.salon}</span>
          <span className="muted small">{inDays > 0 ? t.inDays(inDays) : t.ongoing}</span>
        </div>
        <h3>{e.name}</h3>
        <p className="muted small meta-line">
          <Icon name="pin" size={15} />
          <span>
            {e.city}
            {e.venue ? ` · ${e.venue}` : ""}
          </span>
        </p>
        <p className="muted small meta-line">
          <Icon name="calendar" size={15} />
          <span>
            {f.dateRange(e.startsOn, e.endsOn)} · {t.days(eventDayCount(e.startsOn, e.endsOn))}
          </span>
        </p>
        <div className="inline" style={{ gap: 6 }}>
          <span className="tag">{dl.specialty(e.specialty ?? e.sector)}</span>
          <span className="tag">{t.available(e.available)}</span>
        </div>
      </div>
      <Link className="clay s btn sm" href={`/reserver/nouveau?salon=${e.slug}`} prefetch={false}>
        {t.staff}
      </Link>
    </article>
  );
}
