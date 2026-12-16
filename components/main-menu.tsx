"use client";
import { Icon, ROLE_ICONS, type IconName } from "./icons";

import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { splitLang } from "@/lib/i18n/config";
import { common } from "@/lib/i18n/messages/common";
import { useMessages } from "./i18n";

type Role = "exposant" | "commercial" | "admin" | null;

/** Ancres de la page « Nos offres » (une section par offre). */
export const OFFER_ANCHORS = ["hotesse", "traducteur", "commercial", "demonstrateur", "consultant-rp", "commercial-detache"] as const;

/**
 * Menu principal : Événements · Nos offres (sous-menu) · Entreprises · Indépendants (· Admin).
 * Sur grand écran, les rubriques sont en ligne et « Nos offres » ouvre une liste déroulante.
 * Sur petit écran, un bouton « Menu » déplie un panneau dans le flux de l'en-tête (pas de superposition ni de
 * défilement horizontal). Motif « disclosure » accessible : boutons aria-expanded, Échap referme et rend le focus.
 */
export function MainMenu({ role }: { role: Role }) {
  const t = useMessages(common).nav;
  const { path } = splitLang(usePathname() || "/");
  // ouvert pour la page courante seulement : changer de page referme tout, sans effet ni rendu supplémentaire
  const [panelFor, setPanelFor] = useState<string | null>(null);
  const [offersFor, setOffersFor] = useState<string | null>(null);
  const panel = panelFor === path;
  const offers = offersFor === path;
  const setPanel = (open: boolean | ((v: boolean) => boolean)) => setPanelFor((cur) => ((typeof open === "function" ? open(cur === path) : open) ? path : null));
  const setOffers = (open: boolean | ((v: boolean) => boolean)) => setOffersFor((cur) => ((typeof open === "function" ? open(cur === path) : open) ? path : null));
  const panelBtn = useRef<HTMLButtonElement>(null);
  const offersBtn = useRef<HTMLButtonElement>(null);
  const offersBox = useRef<HTMLLIElement>(null);
  const panelBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!panel && !offers) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (offers) {
        setOffersFor(null);
        offersBtn.current?.focus();
      } else {
        setPanelFor(null);
        panelBtn.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (offers && !offersBox.current?.contains(target)) setOffersFor(null);
      if (panel && !panelBox.current?.contains(target) && !panelBtn.current?.contains(target)) setPanelFor(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [panel, offers]);

  const companies = role === "exposant" ? "/entreprise" : "/entreprises";
  const freelancers = role === "commercial" ? "/commercial" : "/independants";
  const offerItems: [string, string, IconName][] = [
    [t.offerItems.hostess, "hotesse", ROLE_ICONS.accueil],
    [t.offerItems.translator, "traducteur", ROLE_ICONS.interprete],
    [t.offerItems.sales, "commercial", ROLE_ICONS.commercial],
    [t.offerItems.demonstrator, "demonstrateur", ROLE_ICONS.demonstrateur],
    [t.offerItems.pr, "consultant-rp", ROLE_ICONS.rp],
    [t.offerItems.detached, "commercial-detache", ROLE_ICONS.prospecteur],
  ];
  const on = {
    events: path.startsWith("/evenements"),
    offers: path.startsWith("/offres"),
    companies: path.startsWith("/entreprise") || path.startsWith("/reserver"),
    freelancers: path.startsWith("/commercial") || path.startsWith("/independants"),
    admin: path.startsWith("/admin"),
  };
  const item = (href: string, label: string, active: boolean) => (
    <Link href={href} className={active ? "menu-link on" : "menu-link"} aria-current={active ? "page" : undefined}>
      {label}
    </Link>
  );

  return (
    <>
      <button
        ref={panelBtn}
        type="button"
        className="clay s menu-toggle"
        aria-expanded={panel}
        aria-controls="nav-panel"
        onClick={() => setPanel((v) => !v)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          {panel ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span className="menu-label">{t.menu}</span>
      </button>
      <div id="nav-panel" ref={panelBox} className={panel ? "mainmenu open" : "mainmenu"}>
        <ul className="menu-list sunk">
          <li>{item("/evenements", t.events, on.events)}</li>
          <li
            ref={offersBox}
            className="has-sub"
            onBlur={(e) => {
              if (!offersBox.current?.contains(e.relatedTarget as Node | null)) setOffers(false);
            }}
          >
            <button
              ref={offersBtn}
              type="button"
              className={on.offers ? "menu-link on" : "menu-link"}
              aria-expanded={offers}
              aria-controls="menu-offres"
              onClick={() => setOffers((v) => !v)}
            >
              {t.offers}
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={offers ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
              </svg>
            </button>
            <ul id="menu-offres" className="submenu" hidden={!offers}>
              {offerItems.map(([label, anchor, icon]) => (
                <li key={anchor}>
                  <Link href={`/offres#${anchor}`} className="submenu-link">
                    <Icon name={icon} size={16} />
                    {label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/offres" className="submenu-link all">
                  <Icon name="grid" size={16} />
                  {t.offerItems.all}
                </Link>
              </li>
            </ul>
          </li>
          <li>{item(companies, t.companies, on.companies)}</li>
          <li>{item(freelancers, t.freelancers, on.freelancers)}</li>
          {role === "admin" && <li>{item("/admin", t.admin, on.admin)}</li>}
          {role === null && (
            <li className="menu-signup">
              <Link href="/comptes" className="clay s btn sm butter">
                {t.createAccount}
              </Link>
            </li>
          )}
          {(role === null || role === "exposant") && (
            <li className="menu-cta">
              <Link href="/reserver/nouveau" prefetch={false} className="clay s btn sm">
                {t.bookTeam}
              </Link>
            </li>
          )}
        </ul>
      </div>
    </>
  );
}
