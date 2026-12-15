import { formatSiren, PUBLISHER, publisherLegalName } from "@/lib/publisher";

const Todo = ({ children }: { children: string }) => <span className="todo">[{children}]</span>;

/**
 * Identité de l'éditeur en tête des factures et des avoirs (lib/publisher.ts) : nom suivi de « EI », adresse,
 * SIRET et régime de TVA. Une valeur non renseignée reste surlignée « à compléter ».
 */
export function PublisherLine() {
  return (
    <>
      {publisherLegalName()} · {PUBLISHER.address || <Todo>adresse</Todo>}
      <br />
      SIRET {PUBLISHER.siret ? formatSiren(PUBLISHER.siret) : <Todo>14 chiffres</Todo>} ·{" "}
      {PUBLISHER.vatFranchise ? "TVA non applicable, art. 293 B du CGI" : <>TVA {PUBLISHER.vatNumber || <Todo>numéro</Todo>}</>}
    </>
  );
}
