"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { common } from "@/lib/i18n/messages/common";
import { useMessages } from "./i18n";

/**
 * Bande qui défile horizontalement (salons de l'accueil, profils à l'honneur) : défilement au doigt ou à la molette,
 * et flèches ‹ › qui avancent d'un élément. Les flèches disparaissent quand tout tient à l'écran. Les éléments
 * sont rendus côté serveur et passés en enfants : rien d'autre n'est envoyé au navigateur.
 */
export function Scroller({ children, label, single = false }: { children: ReactNode; label: string; single?: boolean }) {
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const t = useMessages(common).scroller;
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setEdge({ start: el.scrollLeft <= 4, end: el.scrollLeft >= max - 4 });
    };
    // le premier appel de l'observateur donne l'état de départ (tout tient à l'écran ou non)
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  const go = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const step = first ? first.getBoundingClientRect().width + gap : el.clientWidth;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * step, behavior: smooth ? "smooth" : "auto" });
  };

  const fits = edge.start && edge.end;
  return (
    <div className={`scroller${single ? " single" : ""}${fits ? " fits" : ""}`} role="region" aria-label={label}>
      <button type="button" className="clay s scroller-btn prev" onClick={() => go(-1)} disabled={edge.start} aria-controls={id} aria-label={t.prev} hidden={fits}>
        <span aria-hidden="true">‹</span>
      </button>
      <div className="scroller-track" id={id} ref={track}>
        {children}
      </div>
      <button type="button" className="clay s scroller-btn next" onClick={() => go(1)} disabled={edge.end} aria-controls={id} aria-label={t.next} hidden={fits}>
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
