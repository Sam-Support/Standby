/**
 * Identité de l'éditeur de stand-by, reprise partout où la loi la demande : mentions légales, en-tête des factures
 * et des avoirs, mandat d'autofacturation, politique de confidentialité.
 *
 * L'éditeur est l'entreprise individuelle (micro-entreprise) de Julien Le Bars. Une valeur vide s'affiche
 * « [à compléter] » sur le site, surlignée, jusqu'à ce qu'elle soit renseignée ici.
 *
 * TVA : en franchise en base (art. 293 B du CGI), aucune TVA n'est facturée. Le taux appliqué aux devis et aux
 * factures est le réglage « TVA » de /admin/tarification : il doit être à 0 % tant que `vatFranchise` est vrai.
 */
export const PUBLISHER = {
  /** nom de l'entrepreneur, suivi de « EI » sur les documents (art. R. 526-27 du Code de commerce) */
  name: "Julien Le Bars",
  /** nom commercial */
  tradeName: "Stand-By",
  /** Registre national des entreprises (annuaire des entreprises, réouverture au 2 janvier 2027) */
  siren: "502822547",
  /** établissement siège */
  siret: "50282254700027",
  /** adresse de l'entreprise (domicile ou domiciliation) */
  address: "153 boulevard Brune, 75014 Paris",
  /** adresse de contact de Stand-By */
  email: "contact@stand-by.fr",
  /** téléphone de l'entrepreneur (mentions légales, LCEN art. 6) */
  phone: "06 11 46 43 37",
  /** franchise en base de TVA : « TVA non applicable, art. 293 B du CGI » */
  vatFranchise: true,
  /** numéro de TVA intracommunautaire, seulement hors franchise */
  vatNumber: "",
  /** directeur de la publication */
  director: "Julien Le Bars",
} as const;

/** Valeur à afficher, ou le texte « à compléter » entre crochets (surligné par les pages légales). */
export const filled = (v: string, todo: string) => (v.trim() ? v : `[${todo}]`);

/** Espaces insécables : un numéro (SIRET, téléphone) ne se coupe pas en fin de ligne. */
export const keepTogether = (v: string) => v.replace(/ /g, "\u00a0");

/** SIREN ou SIRET lisible, sans retour à la ligne : « 123 456 789 » ou « 123 456 789 00012 ». */
export function formatSiren(v: string) {
  const d = v.replace(/\D/g, "");
  if (d.length === 9) return keepTogether(`${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`);
  if (d.length === 14) return keepTogether(`${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`);
  return v;
}

/** Nom légal de l'éditeur sur les documents : « Julien Le Bars EI (Stand-By) ». */
export const publisherLegalName = () => `${PUBLISHER.name} EI${PUBLISHER.tradeName ? ` (${PUBLISHER.tradeName})` : ""}`;
