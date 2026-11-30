import Link from "@/components/link";
import { asc } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { ActionForm, Submit } from "@/components/action-form";
import { PageHead, Status } from "@/components/ui";
import { dateRange, longDate, todayIso } from "@/lib/format";
import { fetchLogosAction, importCsvAction } from "../actions";
import { logoStatus } from "./event-form";
import { requireAdmin } from "@/lib/auth/session";

export const metadata = { title: "Salons et foires" };
// import et récupération des logos : jusqu'à 5 minutes pour les actions de cette page
export const maxDuration = 300;

export default async function Page() {
  await requireAdmin(); // le layout ne suffit pas : une navigation côté client ne le réexécute pas
  const db = await getDb();
  const events = await db.select().from(s.events).orderBy(asc(s.events.startsOn));
  const today = todayIso();
  const pending = events.filter((e) => e.reviewStatus === "en_attente").length;
  const logosToFetch = events.filter((e) => e.logoSourceUrl && !e.logoPath).length;
  return (
    <>
      <PageHead
        label="Administration"
        title="Salons et foires"
        actions={
          <span className="inline">
            <Link className="clay s btn sm ghost" href="/admin/salons/propositions">
              Salons proposés{pending ? ` (${pending})` : ""}
            </Link>
            <Link className="clay btn sm" href="/admin/salons/nouveau">
              Nouveau salon
            </Link>
          </span>
        }
      >
        Le calendrier affiché sur l’accueil et dans la réservation. Marquez les dates comme vérifiées après contrôle sur le site de l’organisateur.
      </PageHead>
      {pending > 0 && (
        <p className="note info">
          {pending} salon(s) proposé(s) par des entreprises à valider. <Link href="/admin/salons/propositions">Voir les salons proposés</Link>
        </p>
      )}
      <section className="clay panel">
        <h2>Import Excel ou CSV</h2>
        <p className="muted small">
          Téléchargez le modèle, remplissez une ligne par salon ou foire, puis importez le fichier. Colonnes : nom ; type (salon/foire) ; ville ; début
          (AAAA-MM-JJ) ; fin ; montage ; secteur ; spécialité ; site ; lieu ; logo (URL) ; vérifié le. L’import crée des événements et ignore ceux qui
          existent déjà (même nom, même année). Les logos indiqués sont téléchargés après l’import, puis toutes les 15 minutes.
        </p>
        <div className="inline">
          <a className="clay s btn sm butter" href="/admin/salons/modele" download>
            Télécharger le modèle Excel
          </a>
        </div>
        <ActionForm action={importCsvAction} className="inline">
          <input className="input" type="file" name="csv" accept=".xlsx,.csv,.txt" required aria-label="Fichier Excel ou CSV" style={{ maxWidth: 320 }} />
          <Submit className="clay s btn sm" pending="Import…">Importer</Submit>
        </ActionForm>
        {logosToFetch > 0 && (
          <ActionForm action={fetchLogosAction} className="inline">
            <label className="check">
              <input type="checkbox" name="retry" />
              Réessayer aussi les logos en erreur
            </label>
            <Submit className="clay s btn sm ghost" pending="Récupération…">
              Récupérer les logos manquants ({logosToFetch})
            </Submit>
          </ActionForm>
        )}
      </section>
      <section className="clay panel">
        <h2>Calendrier ({events.length})</h2>
        <div className="tblwrap">
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">Événement</th>
                <th scope="col">Type</th>
                <th scope="col">Ville</th>
                <th scope="col">Dates</th>
                <th scope="col">Logo</th>
                <th scope="col">Vérifié</th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/admin/salons/${e.id}`}>{e.name}</Link>
                  </td>
                  <td>{e.kind === "salon" ? "Salon pro" : "Foire"}</td>
                  <td>{e.city}</td>
                  <td>{dateRange(e.startsOn, e.endsOn, true)}</td>
                  <td>
                    {e.logoPath ? (
                      `${logoStatus(e).shown ? "affiché" : "hors dimensions"}${e.logoAuthorized ? " · accord" : ""}`
                    ) : e.logoFetchError ? (
                      <span className="todo" title={e.logoFetchError}>
                        erreur
                      </span>
                    ) : e.logoSourceUrl ? (
                      "à récupérer"
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>{e.verifiedOn ? longDate(e.verifiedOn) : <span className="todo">à vérifier</span>}</td>
                  <td>
                    {e.reviewStatus === "en_attente" ? (
                      <Status tone="warn">À valider</Status>
                    ) : e.reviewStatus === "refuse" ? (
                      <Status>Refusé</Status>
                    ) : !e.published ? (
                      <Status>Masqué</Status>
                    ) : e.endsOn < today ? (
                      <Status>Passé</Status>
                    ) : (
                      <Status tone="ok">Publié</Status>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
