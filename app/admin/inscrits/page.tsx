import Link from "@/components/link";
import { and, asc, desc, eq, inArray, isNotNull, lte } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { ActionForm, Submit } from "@/components/action-form";
import { Avatar, PageHead, Status } from "@/components/ui";
import { DOCUMENT_TYPES, ROLES, type DocumentKey, type RoleKey } from "@/lib/domain";
import { addDays, hourly, longDate, todayIso } from "@/lib/format";
import { SIRET_LABELS, siretNameMatches } from "@/lib/services/compliance";
import { formatSiret } from "@/lib/siret";
import { fileUrl } from "@/lib/storage";
import { companyLogoAction, confirmCompanyAction, featureFreelancerAction, freelancerStatusAction, removeCompanyLogoAction, reviewDocAction } from "../actions";
import { logoFits, logoProblem } from "@/lib/logo";
import { requireAdmin } from "@/lib/auth/session";

export const metadata = { title: "Inscrits à vérifier" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tous?: string }> }) {
  await requireAdmin(); // le layout ne suffit pas : une navigation côté client ne le réexécute pas
  const { tous } = await searchParams;
  const db = await getDb();
  const today = todayIso();
  const rows = await db
    .select({ f: s.freelancers, p: s.profiles })
    .from(s.freelancers)
    .innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId))
    .where(tous ? undefined : inArray(s.freelancers.status, ["en_revue", "refuse"]))
    .orderBy(desc(s.freelancers.createdAt))
    .limit(100);
  const docs = rows.length ? await db.select().from(s.freelancerDocuments).where(inArray(s.freelancerDocuments.freelancerId, rows.map((r) => r.f.id))) : [];
  const expiring = await db
    .select({ d: s.freelancerDocuments, p: s.profiles })
    .from(s.freelancerDocuments)
    .innerJoin(s.freelancers, eq(s.freelancers.id, s.freelancerDocuments.freelancerId))
    .innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId))
    .where(and(eq(s.freelancerDocuments.type, "urssaf"), isNotNull(s.freelancerDocuments.validUntil), lte(s.freelancerDocuments.validUntil, addDays(today, 30))))
    .orderBy(asc(s.freelancerDocuments.validUntil));
  const blocked = await db
    .select({ f: s.freelancers, p: s.profiles })
    .from(s.freelancers)
    .innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId))
    .where(isNotNull(s.freelancers.blockedReason));
  const companies = await db.select().from(s.companies).orderBy(desc(s.companies.createdAt)).limit(20);

  return (
    <>
      <PageHead label="Administration" title="Inscrits">
        Le SIRET est contrôlé dans SIRENE à l’inscription puis tous les 30 jours ; la pièce d’identité et le RIB sont validés automatiquement quand
        Stripe les a vérifiés. Il reste à contrôler l’attestation URSSAF (code de sécurité sur urssaf.fr) et sa date de délivrance. Dans « Tous
        les commerciaux », « Mettre à l’honneur » affiche un profil validé sur l’accueil et /profils (plusieurs à la fois, prénom et initiale du
        nom), dès que l’indépendant a coché « Profil public » dans son profil. Logos des entreprises : en bas de page, avec leur accord écrit.
      </PageHead>
      <div className="inline">
        <Link className={`clay s btn xs ${tous ? "ghost" : ""}`} href="/admin/inscrits">À vérifier</Link>
        <Link className={`clay s btn xs ${tous ? "" : "ghost"}`} href="/admin/inscrits?tous=1">Tous les commerciaux</Link>
      </div>

      {(expiring.length > 0 || blocked.length > 0) && (
        <div className="grid2">
          <section className="clay panel">
            <h2>Attestations URSSAF à échéance (30 jours)</h2>
            {expiring.length === 0 && <p className="muted small">Aucune.</p>}
            {expiring.map(({ d, p }) => (
              <div key={d.id} className="dev">
                <span>{p.firstName} {p.lastName}</span>
                <Status tone={d.validUntil! < today ? "warn" : "info"}>{d.validUntil! < today ? "expirée le " : "jusqu’au "}{longDate(d.validUntil!)}</Status>
              </div>
            ))}
          </section>
          <section className="clay panel">
            <h2>Retirés du matching</h2>
            {blocked.length === 0 && <p className="muted small">Aucun.</p>}
            {blocked.map(({ f, p }) => (
              <div key={f.id} className="stack" style={{ gap: 2 }}>
                <b>{p.firstName} {p.lastName}</b>
                <span className="muted small">{f.blockedReason}</span>
              </div>
            ))}
          </section>
        </div>
      )}

      {rows.length === 0 && <p className="muted">Aucun profil en attente.</p>}
      {rows.map(({ f, p }) => {
        const nameOk = siretNameMatches(f.siretName, p.firstName, p.lastName);
        return (
          <section key={f.id} className="clay panel">
            <div className="row-between">
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <Avatar first={p.firstName} last={p.lastName} color={f.avatarColor} size={44} photoUrl={fileUrl(f.photoPath)} />
                <div>
                  <Link href={`/admin/inscrits/${f.id}`}>
                    <b>{p.firstName} {p.lastName}</b>
                  </Link>{" "}
                  <span className="muted small">· {p.email} · {p.phone}</span>
                  <div className="muted small">
                    {f.roles.map((r) => ROLES[r as RoleKey]?.short).join(", ")} · {[f.city, ...f.otherCities].filter(Boolean).join(", ")} · {hourly(f.hourlyRateCents)} · inscrit le{" "}
                    {longDate(f.createdAt)}
                  </div>
                </div>
              </div>
              <span className="inline">
                <Status tone={f.status === "valide" ? "ok" : f.status === "refuse" ? "warn" : "info"}>{f.status.replace("_", " ")}</Status>
                {f.featuredSince && (
                  <Status tone={f.publicProfileConsentAt ? "info" : "warn"}>
                    {f.publicProfileConsentAt ? "à l’honneur sur l’accueil" : "à l’honneur, en attente de son accord"}
                  </Status>
                )}
                {f.status === "valide" && !f.blockedReason && (
                  <ActionForm action={featureFreelancerAction.bind(null, f.id, !f.featuredSince)}>
                    <Submit className="clay s btn xs ghost" pending="…">
                      {f.featuredSince ? "Retirer de l’accueil" : "Mettre à l’honneur"}
                    </Submit>
                  </ActionForm>
                )}
                {f.status !== "valide" && (
                  <ActionForm action={freelancerStatusAction.bind(null, f.id, "valide")}>
                    <Submit className="clay s btn xs ok">Valider le profil</Submit>
                  </ActionForm>
                )}
                {f.status === "valide" && (
                  <ActionForm action={freelancerStatusAction.bind(null, f.id, "refuse")}>
                    <Submit className="clay s btn xs danger">Suspendre</Submit>
                  </ActionForm>
                )}
              </span>
            </div>
            <div className="brow">
              <span>
                <b>SIRET</b> {f.siret ? formatSiret(f.siret) : "—"}{" "}
                <Status tone={f.siretStatus === "actif" ? "ok" : f.siretStatus === "inconnu" ? "info" : "warn"}>{SIRET_LABELS[f.siretStatus] ?? f.siretStatus}</Status>
                {f.siretName && (
                  <span className="muted small">
                    {" "}
                    · SIRENE : {f.siretName} {nameOk ? "(nom conforme)" : "(nom différent du compte : à vérifier)"}
                  </span>
                )}
              </span>
              {f.siretCheckedAt && <span className="muted small">contrôlé le {longDate(f.siretCheckedAt)}</span>}
            </div>
            <div className="brow">
              <span>
                <b>Réseaux</b>{" "}
                {f.linkedinUrl ? <a href={f.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a> : <span className="muted small">LinkedIn non fourni</span>}
                {" · "}
                {f.instagramUrl ? <a href={f.instagramUrl} target="_blank" rel="noopener noreferrer">Instagram</a> : <span className="muted small">Instagram non fourni</span>}
              </span>
              <span className="muted small">visibles seulement par l’équipe</span>
            </div>
            <div className="brow">
              <span>
                <b>Vous venez de la part de qui ?</b> {f.referredBy ?? <span className="muted small">non renseigné</span>}
              </span>
              <Link className="small" href={`/admin/inscrits/${f.id}`}>
                Fiche et modification
              </Link>
            </div>
            {f.blockedReason && <p className="note err">Retiré du matching : {f.blockedReason}</p>}
            {(Object.keys(DOCUMENT_TYPES) as DocumentKey[]).map((t) => {
              const d = docs.find((x) => x.freelancerId === f.id && x.type === t);
              const url = fileUrl(d?.path);
              return (
                <div key={t} className="brow">
                  <span>
                    <b>{DOCUMENT_TYPES[t]}</b>{" "}
                    {d ? (
                      <>
                        · {url ? <a href={url} target="_blank" rel="noopener">{d.filename}</a> : d.filename}{" "}
                        <Status tone={d.status === "valide" ? "ok" : d.status === "refuse" ? "warn" : "info"}>
                          {d.source === "stripe" ? "vérifié par Stripe" : d.status.replace("_", " ")}
                        </Status>
                        {d.issuedOn && <span className="muted small"> · délivrée le {longDate(d.issuedOn)}</span>}
                        {d.validUntil && <span className="muted small"> · valable jusqu’au {longDate(d.validUntil)}</span>}
                      </>
                    ) : (
                      <span className="muted small">· non fourni</span>
                    )}
                  </span>
                  {d && d.status !== "valide" && (
                    <span className="inline" style={{ gap: 6 }}>
                      <ActionForm action={reviewDocAction.bind(null, d.id, "valide")} className="inline" style={{ gap: 6 }}>
                        {t === "urssaf" && (
                          <input
                            className="input"
                            type="date"
                            name="issuedOn"
                            defaultValue={d.issuedOn ?? ""}
                            aria-label="Date de délivrance de l’attestation"
                            required
                            style={{ width: 160, minHeight: 36, padding: "6px 10px", fontSize: 14 }}
                          />
                        )}
                        <Submit className="clay s btn xs ok">Valider</Submit>
                      </ActionForm>
                      <ActionForm action={reviewDocAction.bind(null, d.id, "refuse")} className="inline" style={{ gap: 6 }}>
                        <input className="input" name="comment" placeholder="Motif du refus" aria-label="Motif du refus" style={{ width: 200, minHeight: 36, padding: "6px 10px", fontSize: 14 }} />
                        <Submit className="clay s btn xs danger">Refuser</Submit>
                      </ActionForm>
                    </span>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
      <section className="clay panel">
        <h2>Dernières entreprises inscrites</h2>
        {companies.map((c) => (
          <div key={c.id} className="brow">
            <span>
              <b>{c.name}</b> · SIRET {formatSiret(c.siret)} {c.siretVerified ? <Status tone="ok">vérifiée</Status> : <Status tone="warn">à vérifier</Status>}
              <br />
              <span className="muted small">
                {c.siretName ? `SIRENE : ${c.siretName}${c.siretVerified ? "" : " (nom différent de la raison sociale saisie)"}` : "Nom SIRENE non disponible"}
                {" · "}
                {longDate(c.createdAt)}
                {c.onboardingStep <= 4 ? " · inscription inachevée" : ""}
              </span>
            </span>
            <span className="inline">
              {!c.siretVerified && (
                <ActionForm action={confirmCompanyAction.bind(null, c.id)}>
                  <Submit className="clay s btn xs ghost" pending="…">Confirmer l’identité</Submit>
                </ActionForm>
              )}
            </span>
            {/* logo de référence : montré sur le profil public des commerciaux de ses missions terminées, avec accord écrit */}
            <ActionForm action={companyLogoAction.bind(null, c.id)} className="stack" style={{ gap: 8, flexBasis: "100%" }}>
              <span className="inline" style={{ gap: 10 }}>
                {c.logoPath ? (
                  <span className="client-logos" style={{ margin: 0 }}>
                    <span className="clay s" style={{ ["--c" as string]: "#fff", borderRadius: 10, height: 44, padding: "6px 10px", display: "grid", placeItems: "center" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={fileUrl(c.logoPath)!} alt={`Logo de ${c.name}`} style={{ maxHeight: 32, maxWidth: 96, objectFit: "contain" }} />
                    </span>
                  </span>
                ) : (
                  <span className="muted small">Pas de logo</span>
                )}
                {c.logoPath && !logoFits({ width: c.logoWidth, height: c.logoHeight, vector: c.logoPath.endsWith(".svg") }) && (
                  <Status tone="warn">{logoProblem(c.logoWidth && c.logoHeight ? { width: c.logoWidth, height: c.logoHeight, vector: c.logoPath.endsWith(".svg") } : null) ?? "hors format"}</Status>
                )}
                {c.logoReferenceAt ? <Status tone="ok">référence autorisée le {longDate(c.logoReferenceAt)}</Status> : c.logoPath ? <Status tone="info">non affiché : pas d’accord</Status> : null}
              </span>
              <span className="inline" style={{ gap: 8 }}>
                <input className="input" type="file" name="logo" accept=".png,.jpg,.jpeg,.webp,.svg" aria-label={`Logo de ${c.name}`} style={{ maxWidth: 240, minHeight: 40 }} />
                <label className="check" style={{ fontWeight: 500 }}>
                  <input type="checkbox" name="reference" defaultChecked={Boolean(c.logoReferenceAt)} />
                  <span>Accord écrit de l’entreprise pour afficher ce logo comme référence</span>
                </label>
                <Submit className="clay s btn xs" pending="…">Enregistrer le logo</Submit>
              </span>
            </ActionForm>
            {c.logoPath && (
              <ActionForm action={removeCompanyLogoAction.bind(null, c.id)}>
                <Submit className="clay s btn xs ghost" pending="…">Retirer le logo</Submit>
              </ActionForm>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
