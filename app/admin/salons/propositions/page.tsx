import Link from "@/components/link";
import { and, count, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { ActionForm, Submit } from "@/components/action-form";
import { BackLink, PageHead, Status } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/session";
import { publicEvent } from "@/lib/event-filters";
import { dateRange, longDateTime } from "@/lib/format";
import { refuseEventAction, validateEventAction } from "../../actions";

export const metadata = { title: "Salons proposés" };

/** Salons et foires proposés par les entreprises : vérifier, puis valider (publication) ou refuser avec un motif. */
export default async function Page() {
  await requireAdmin(); // le layout ne suffit pas : une navigation côté client ne le réexécute pas
  const db = await getDb();
  const rows = await db
    .select({ e: s.events, company: s.companies.name, proposer: s.profiles.email, verified: s.profiles.emailVerifiedAt })
    .from(s.events)
    .leftJoin(s.companies, eq(s.companies.id, s.events.submittedByCompanyId))
    .leftJoin(s.profiles, eq(s.profiles.id, s.events.submittedBy))
    .where(inArray(s.events.reviewStatus, ["en_attente", "refuse"]))
    .orderBy(desc(s.events.createdAt))
    .limit(100);
  const pending = rows.filter((r) => r.e.reviewStatus === "en_attente");
  const refused = rows.filter((r) => r.e.reviewStatus === "refuse").slice(0, 20);
  const drafts = pending.length
    ? await db
        .select({ eventId: s.bookings.eventId, n: count() })
        .from(s.bookings)
        .where(inArray(s.bookings.eventId, pending.map((r) => r.e.id)))
        .groupBy(s.bookings.eventId)
    : [];

  // salons publiés aux mêmes dates : doublons possibles (le refus peut y rattacher les réservations)
  const candidates = async (e: typeof s.events.$inferSelect) =>
    db
      .select({ id: s.events.id, name: s.events.name, city: s.events.city, startsOn: s.events.startsOn, endsOn: s.events.endsOn })
      .from(s.events)
      .where(and(publicEvent(), lte(s.events.startsOn, e.endsOn), gte(s.events.endsOn, e.startsOn)))
      .limit(30);

  return (
    <>
      <BackLink href="/admin/salons">Salons et foires</BackLink>
      <PageHead label="Administration" title="Salons proposés">
        Les entreprises ajoutent ici les salons absents du calendrier. Vérifiez le nom, les dates et le lieu sur le site de l’organisateur, puis
        validez : le salon est publié et l’entreprise peut envoyer sa réservation. Si c’est un doublon, refusez en choisissant le salon existant :
        les réservations en cours y sont rattachées.
      </PageHead>
      {pending.length === 0 && <p className="muted">Aucun salon en attente de validation.</p>}
      {await Promise.all(
        pending.map(async ({ e, company, proposer, verified }) => {
          const same = await candidates(e);
          const n = drafts.find((d) => d.eventId === e.id)?.n ?? 0;
          return (
            <section key={e.id} className="clay panel">
              <div className="row-between">
                <div>
                  <h2>{e.name}</h2>
                  <p className="muted small">
                    {e.kind === "salon" ? "Salon pro" : "Foire"} · {e.city}
                    {e.venue ? ` · ${e.venue}` : ""} · {dateRange(e.startsOn, e.endsOn)}
                    {e.setupOn ? ` · montage le ${e.setupOn}` : ""} · {e.sector}
                  </p>
                </div>
                <Status tone="warn">À valider</Status>
              </div>
              <div className="brow">
                <span>
                  <b>Proposé par</b> {company ?? "entreprise supprimée"} · {proposer ?? "—"} {verified ? "(e-mail confirmé)" : "(e-mail non confirmé)"} ·{" "}
                  {longDateTime(e.createdAt)}
                </span>
                <span className="muted small">{n} réservation(s) sur ce salon</span>
              </div>
              <div className="brow">
                <span>
                  <b>Site</b>{" "}
                  {e.siteUrl ? (
                    <a href={e.siteUrl} target="_blank" rel="noopener noreferrer nofollow">
                      {e.siteUrl}
                    </a>
                  ) : (
                    <span className="muted">non indiqué</span>
                  )}
                </span>
              </div>
              {e.proposalNote && <p style={{ whiteSpace: "pre-wrap" }}>« {e.proposalNote} »</p>}
              {same.length > 0 && (
                <p className="note info">
                  Salons publiés aux mêmes dates : {same.map((x) => `${x.name} (${x.city})`).join(", ")}. Vérifiez qu’il ne s’agit pas d’un doublon.
                </p>
              )}
              <div className="inline" style={{ alignItems: "flex-end", gap: 14 }}>
                <ActionForm action={validateEventAction.bind(null, e.id)} className="inline" style={{ gap: 10 }}>
                  <label className="check">
                    <input type="checkbox" name="verified" />
                    Dates vérifiées sur le site de l’organisateur
                  </label>
                  <Submit className="clay s btn sm ok" pending="…">
                    Valider et publier
                  </Submit>
                </ActionForm>
                <Link className="clay s btn sm ghost" href={`/admin/salons/${e.id}`}>
                  Modifier
                </Link>
              </div>
              <ActionForm action={refuseEventAction.bind(null, e.id)} className="inline" style={{ alignItems: "flex-end", gap: 10 }}>
                <label className="field" style={{ flex: "1 1 260px" }}>
                  Motif du refus (transmis à l’entreprise)
                  <input className="input" name="reason" required maxLength={500} />
                </label>
                <label className="field" style={{ flex: "1 1 220px" }}>
                  Doublon de (facultatif)
                  <select className="input" name="replacement" defaultValue="">
                    <option value="">Aucun</option>
                    {same.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.city} · {dateRange(x.startsOn, x.endsOn, true)}
                      </option>
                    ))}
                  </select>
                </label>
                <Submit className="clay s btn sm danger" pending="…">
                  Refuser
                </Submit>
              </ActionForm>
            </section>
          );
        }),
      )}
      {refused.length > 0 && (
        <section className="clay panel">
          <h2>Refusés récemment</h2>
          {refused.map(({ e, company }) => (
            <div key={e.id} className="brow">
              <span>
                <b>{e.name}</b> · {e.city} · {dateRange(e.startsOn, e.endsOn, true)} · {company ?? "—"}
              </span>
              <span className="muted small">{e.reviewNote}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
