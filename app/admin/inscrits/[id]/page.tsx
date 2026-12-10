import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema as s } from "@/db";
import { ActionForm, Submit } from "@/components/action-form";
import { OrderedChips } from "@/components/ordered-chips";
import { PhotoInput } from "@/components/photo-input";
import { SpecialtyPicker } from "@/components/specialty-picker";
import { Avatar, BackLink, Chip, PageHead, Status } from "@/components/ui";
import { requireAdmin } from "@/lib/auth/session";
import { LANGUAGES, SIGNUP_ROLE_ORDER } from "@/lib/domain";
import { hourly, longDate } from "@/lib/format";
import { domainLabels } from "@/lib/i18n/messages/domain";
import { profileFields } from "@/lib/i18n/messages/profile-fields";
import { fileUrl } from "@/lib/storage";
import { adminFreelancerIdentityAction, adminFreelancerPhotoAction, adminFreelancerSkillsAction, adminRemoveFreelancerPhotoAction } from "../../actions";

export const metadata = { title: "Fiche commercial" };

const TOPS = ["XS", "S", "M", "L", "XL", "XXL"];

/** Fiche d'un commercial : l'équipe Stand-By consulte et corrige son profil (chaque modification est journalisée). */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  await requireAdmin(); // le layout ne suffit pas : une navigation côté client ne le réexécute pas
  const { id } = await params;
  const { ok } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const db = await getDb();
  const [row] = await db.select({ f: s.freelancers, p: s.profiles }).from(s.freelancers).innerJoin(s.profiles, eq(s.profiles.id, s.freelancers.userId)).where(eq(s.freelancers.id, id));
  if (!row) notFound();
  const { f, p } = row;
  const dl = domainLabels("fr");
  const pf = profileFields.fr;
  const otherLanguage = f.languages.find((l) => !LANGUAGES.includes(l)) ?? "";

  return (
    <>
      <BackLink href="/admin/inscrits?tous=1">Inscrits</BackLink>
      {ok && <p className="note ok">Enregistré.</p>}
      <PageHead label="Administration" title={`${p.firstName} ${p.lastName}`}>
        Fiche du commercial : identité, villes, photo, spécialités et tarif. Chaque modification est enregistrée dans le journal d’audit.
      </PageHead>
      <section className="clay panel">
        <div className="row-between">
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <Avatar first={p.firstName} last={p.lastName} color={f.avatarColor} size={64} photoUrl={fileUrl(f.photoPath)} />
            <div>
              <b>
                {p.firstName} {p.lastName}
              </b>
              <div className="muted small">
                {p.email}
                {p.phone ? ` · ${p.phone}` : ""} · inscrit le {longDate(f.createdAt)}
              </div>
              <div className="muted small">
                {[f.city, ...f.otherCities].filter(Boolean).join(", ") || "ville non renseignée"} · {hourly(f.hourlyRateCents)}
                {f.referredBy ? ` · recommandé·e par ${f.referredBy}` : ""}
              </div>
            </div>
          </div>
          <Status tone={f.status === "valide" ? "ok" : f.status === "refuse" ? "warn" : "info"}>{f.status.replace("_", " ")}</Status>
        </div>
      </section>

      <div className="grid2">
        <section className="clay panel" aria-labelledby="photo-title">
          <h2 id="photo-title">Photo de profil</h2>
          <ActionForm action={adminFreelancerPhotoAction.bind(null, f.id)} className="stack" style={{ gap: 12 }}>
            <PhotoInput label="Nouvelle photo" hint="JPG, PNG ou WebP, 5 Mo au maximum, à peu près carrée. Visible par les entreprises dès la sélection." current={fileUrl(f.photoPath)} />
            <div className="inline">
              <Submit className="clay s btn sm">Enregistrer la photo</Submit>
            </div>
          </ActionForm>
          {f.photoPath && (
            <ActionForm action={adminRemoveFreelancerPhotoAction.bind(null, f.id)}>
              <Submit className="clay s btn xs danger" pending="…">
                Retirer la photo
              </Submit>
            </ActionForm>
          )}
        </section>

        <section className="clay panel" aria-labelledby="identity-title">
          <h2 id="identity-title">Identité et villes</h2>
          <ActionForm action={adminFreelancerIdentityAction.bind(null, f.id)} className="stack" style={{ gap: 14 }}>
            <div className="fgrid">
              <label className="field">Prénom<input className="input" name="firstName" required defaultValue={p.firstName} /></label>
              <label className="field">Nom<input className="input" name="lastName" required defaultValue={p.lastName} /></label>
              <label className="field">Téléphone<input className="input" name="phone" type="tel" defaultValue={p.phone ?? ""} /></label>
              <label className="field">{pf.cities.main}<input className="input" name="city" required defaultValue={f.city} /></label>
              <label className="field">{pf.cities.other1}<input className="input" name="otherCity" maxLength={60} defaultValue={f.otherCities[0] ?? ""} /></label>
              <label className="field">{pf.cities.other2}<input className="input" name="otherCity" maxLength={60} defaultValue={f.otherCities[1] ?? ""} /></label>
            </div>
            <label className="field">Présentation<textarea className="input" name="bio" defaultValue={f.bio ?? ""}></textarea></label>
            <label className="field">Vous venez de la part de qui ?<input className="input" name="referredBy" maxLength={120} defaultValue={f.referredBy ?? ""} /></label>
            <div className="fgrid">
              <label className="field">LinkedIn<input className="input" name="linkedin" inputMode="url" defaultValue={f.linkedinUrl ?? ""} /></label>
              <label className="field">Instagram<input className="input" name="instagram" defaultValue={f.instagramUrl ?? ""} /></label>
            </div>
            <div className="inline">
              <Submit className="clay s btn sm">Enregistrer</Submit>
            </div>
          </ActionForm>
        </section>
      </div>

      <section className="clay panel" aria-labelledby="skills-title">
        <h2 id="skills-title">Postes, spécialités, langues, tarif et tailles</h2>
        <ActionForm action={adminFreelancerSkillsAction.bind(null, f.id)} className="stack" style={{ gap: 16 }}>
          <span className="stitle">Postes (le premier est le poste principal)</span>
          <OrderedChips name="roles" options={SIGNUP_ROLE_ORDER.map((r) => ({ value: r, label: dl.role(r).label }))} initial={f.roles} />
          <span className="stitle">Spécialités</span>
          <SpecialtyPicker selected={f.specialties} label={(sp) => dl.specialty(sp)} t={pf.specialties} />
          <span className="stitle">Langues</span>
          <div className="chips">
            {LANGUAGES.map((l) => (
              <Chip key={l} name="languages" value={l} checked={f.languages.includes(l)}>
                {l}
              </Chip>
            ))}
            <input className="input" name="otherLanguage" aria-label="Autre langue" placeholder="Autre" defaultValue={otherLanguage} style={{ width: 160, minHeight: 40, padding: "8px 12px" }} />
          </div>
          <div className="fgrid">
            <label className="field">Tarif horaire (€)<input className="input" name="rate" inputMode="decimal" defaultValue={f.hourlyRateCents / 100} /></label>
            <label className="field">
              Haut
              <select className="input" name="top" defaultValue={f.topSize ?? "M"}>
                {TOPS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="field">Pantalon<input className="input" name="pants" defaultValue={f.pantsSize ?? ""} /></label>
            <label className="field">Pointure<input className="input" name="shoe" defaultValue={f.shoeSize ?? ""} /></label>
          </div>
          <div className="inline">
            <Submit className="clay s btn sm">Enregistrer</Submit>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
