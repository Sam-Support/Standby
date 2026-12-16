import { ExternalLink } from "@/components/external-link";
import { AUTO_ENTREPRISE_URL } from "@/lib/domain";
import { common } from "@/lib/i18n/messages/common";
import { getMessages } from "@/lib/i18n/server";

/**
 * Appel à créer son auto-entreprise (guichet unique de l'INPI), pour les indépendants qui n'ont pas encore de SIRET.
 * « line » : une ligne sous un bouton d'inscription ; « note » : encadré avec une phrase d'explication et un bouton.
 */
export async function AutoEntrepriseCta({ variant = "line" }: { variant?: "line" | "note" }) {
  const t = (await getMessages(common)).autoEntreprise;
  if (variant === "note") {
    return (
      <div className="note info ae-note">
        <p>
          <b>{t.noSiret}</b> {t.lead}
        </p>
        <ExternalLink className="clay s btn sm ghost" href={AUTO_ENTREPRISE_URL}>
          {t.cta}
        </ExternalLink>
      </div>
    );
  }
  return (
    <p className="ae-line small">
      {t.noSiret} <ExternalLink href={AUTO_ENTREPRISE_URL}>{t.cta}</ExternalLink>
    </p>
  );
}
