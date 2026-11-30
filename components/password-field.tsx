"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useMessages } from "@/components/i18n";
import { common } from "@/lib/i18n/messages/common";

/**
 * Champ de mot de passe avec un bouton « œil » pour afficher les caractères.
 * Le bouton est hors du <label> (son texte ne s'ajoute pas au libellé du champ) et garde le même nom accessible :
 * seul aria-pressed change. Le champ repasse en masqué à l'envoi, pour que les gestionnaires de mots de passe le
 * reconnaissent toujours.
 */
export function PasswordField({
  label,
  name,
  autoComplete,
  minLength,
  required = true,
}: {
  label: ReactNode;
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  required?: boolean;
}) {
  const t = useMessages(common).password;
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const hide = () => setShown(false);
    form.addEventListener("submit", hide);
    return () => form.removeEventListener("submit", hide);
  }, []);

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="pw">
        <input
          ref={input}
          id={id}
          className="input"
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          minLength={minLength}
          required={required}
          spellCheck={false}
          autoCapitalize="off"
        />
        <button type="button" className="pw-toggle" aria-controls={id} aria-pressed={shown} onClick={() => setShown((v) => !v)}>
          <span className="sr-only">{t.show}</span>
          {shown ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 3l18 18" />
              <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
              <path d="M9.9 4.2A10.4 10.4 0 0 1 12 4c5 0 8.7 3.4 10 8a11.7 11.7 0 0 1-3 4.6M6.6 6.6A11.6 11.6 0 0 0 2 12c1.3 4.6 5 8 10 8a10.6 10.6 0 0 0 5.4-1.4" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12c1.3-4.6 5-8 10-8s8.7 3.4 10 8c-1.3 4.6-5 8-10 8s-8.7-3.4-10-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </span>
    </div>
  );
}
