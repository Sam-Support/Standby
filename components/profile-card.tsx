import { Icon } from "@/components/icons";
import Link from "@/components/link";
import { Avatar } from "@/components/ui";
import { domainLabels } from "@/lib/i18n/messages/domain";
import { home } from "@/lib/i18n/messages/home";
import { getFmt, getMessages } from "@/lib/i18n/server";
import type { ClientLogo, FeaturedFreelancer } from "@/lib/queries";

/** Logos des entreprises clientes (accord écrit, mission terminée), à la suite de « Profil vérifié ». */
export function ClientLogos({ clients, label }: { clients: ClientLogo[]; label: string }) {
  if (clients.length === 0) return null;
  return (
    <ul className="client-logos" aria-label={label}>
      {clients.map((c) => (
        <li key={c.logoUrl} className="clay s" title={c.name}>
          {/* logos déjà contrôlés (format, contenu) et servis par /api/fichiers */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.logoUrl} alt={c.name} loading="lazy" />
        </li>
      ))}
    </ul>
  );
}

/**
 * Carte d'un profil mis à l'honneur (accueil « Nos meilleurs profils », page /profils) : prénom et initiale du nom,
 * photo, poste et villes, logos clients, note, salons, spécialités et langues. Jamais de coordonnées.
 */
export async function ProfileCard({ p, headingLevel = 3 }: { p: FeaturedFreelancer; headingLevel?: 2 | 3 }) {
  const t = (await getMessages(home)).top;
  const f = await getFmt();
  const dl = domainLabels(f.lang);
  const H = headingLevel === 2 ? "h2" : "h3";
  const cities = [p.city, ...p.otherCities].filter(Boolean).join(" - ");
  return (
    <article className="clay topcard">
      <div className="topcard-id">
        <Avatar first={p.firstName} last={p.lastInitial} color={p.avatarColor} size={88} photoUrl={p.photoUrl} />
        <div>
          <H className="disp">
            {p.firstName}
            {p.lastInitial ? ` ${p.lastInitial}.` : ""}
          </H>
          {p.role && (
            <p className="muted meta-line">
              <Icon name="briefcase" size={16} />
              <span>{dl.role(p.role).label}</span>
            </p>
          )}
          {cities && (
            <p className="muted meta-line">
              <Icon name="pin" size={16} />
              <span>{cities}</span>
            </p>
          )}
          <span className="pill">{t.verified}</span>
          <ClientLogos clients={p.clients} label={t.clients} />
        </div>
      </div>
      <ul className="topcard-facts">
        {p.ratingX10 > 0 && p.ratingsCount > 0 && (
          <li>
            <b className="disp">
              <span aria-hidden="true">★ </span>
              {f.rating(p.ratingX10)}
            </b>
            <span className="muted small">{t.ratingOn(p.ratingsCount)}</span>
          </li>
        )}
        {p.missionsCount > 0 && (
          <li>
            <b className="disp">{p.missionsCount.toLocaleString(f.locale)}</b>
            <span className="muted small">{t.missions(p.missionsCount)}</span>
          </li>
        )}
      </ul>
      <div className="topcard-tags">
        {p.specialties.length > 0 && (
          <div>
            <span className="lab">{t.specialties}</span>
            <div className="inline" style={{ gap: 6 }}>
              {p.specialties.slice(0, 3).map((sp) => (
                <span key={sp} className="tag">{dl.specialty(sp)}</span>
              ))}
            </div>
          </div>
        )}
        {p.languages.length > 0 && (
          <div>
            <span className="lab">{t.languages}</span>
            <div className="inline" style={{ gap: 6 }}>
              {p.languages.map((l) => (
                <span key={l} className="tag">{dl.language(l)}</span>
              ))}
            </div>
          </div>
        )}
        <Link className="clay btn" href="/reserver/nouveau" prefetch={false}>
          {t.cta}
        </Link>
      </div>
    </article>
  );
}
