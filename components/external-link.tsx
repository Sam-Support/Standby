"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { useLang } from "@/components/i18n";

const NEW_TAB = { fr: "(nouvel onglet)", en: "(opens in a new tab)", es: "(se abre en una pestaña nueva)" };

/** Lien vers un autre site : nouvel onglet, sans transmettre la page d'origine, annoncé aux lecteurs d'écran. */
export function ExternalLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const lang = useLang();
  return (
    <a href={href} className={className ? `${className} ext` : "ext"} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon name="external" size={14} />
      <span className="sr-only"> {NEW_TAB[lang] ?? NEW_TAB.fr}</span>
    </a>
  );
}
