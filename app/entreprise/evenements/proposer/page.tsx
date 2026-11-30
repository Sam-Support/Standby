import Link from "@/components/link";
import { ActionForm, Submit } from "@/components/action-form";
import { PageHead } from "@/components/ui";
import { requireCompany } from "@/lib/auth/session";
import { todayIso } from "@/lib/format";
import { proposals } from "@/lib/i18n/messages/proposals";
import { getMessages } from "@/lib/i18n/server";
import { proposeEventAction } from "../../actions";

export async function generateMetadata() {
  return { title: (await getMessages(proposals)).form.meta };
}

/** « Ajouter un événement » : salon ou foire absent du calendrier, validé ensuite par l'équipe Stand-By. */
export default async function Page({ searchParams }: { searchParams: Promise<{ reservation?: string }> }) {
  const { reservation } = await searchParams;
  await requireCompany("/entreprise/evenements/proposer");
  const t = (await getMessages(proposals)).form;
  const bookingId = reservation && /^[0-9a-f-]{36}$/.test(reservation) ? reservation : "";
  const back = bookingId ? `/reserver/${bookingId}/evenement` : "/entreprise";
  const today = todayIso();
  const req = <span className="req">*</span>;
  return (
    <>
      <PageHead label={t.label} title={t.title}>
        {t.lead}
      </PageHead>
      <section className="clay main" style={{ maxWidth: 860 }}>
        <ActionForm action={proposeEventAction} className="stack" style={{ gap: 16 }}>
          <input type="hidden" name="reservation" value={bookingId} />
          <div className="fgrid">
            <label className="field">
              <span>
                {t.name} {req}
              </span>
              <input className="input" name="name" required maxLength={120} />
            </label>
            <label className="field">
              {t.kind}
              <select className="input" name="kind" defaultValue="salon">
                <option value="salon">{t.kinds.salon}</option>
                <option value="foire">{t.kinds.foire}</option>
              </select>
            </label>
            <label className="field">
              <span>
                {t.city} {req}
              </span>
              <input className="input" name="city" required maxLength={80} autoComplete="address-level2" />
            </label>
            <label className="field">
              {t.venue}
              <input className="input" name="venue" maxLength={120} />
            </label>
            <label className="field">
              <span>
                {t.startsOn} {req}
              </span>
              <input className="input" type="date" name="startsOn" required min={today} />
            </label>
            <label className="field">
              <span>
                {t.endsOn} {req}
              </span>
              <input className="input" type="date" name="endsOn" required min={today} />
            </label>
            <label className="field">
              {t.setupOn}
              <input className="input" type="date" name="setupOn" />
            </label>
            <label className="field">
              {t.site}
              <input className="input" name="siteUrl" inputMode="url" placeholder="https://" maxLength={300} />
            </label>
            <label className="field">
              {t.sector}
              <input className="input" name="sector" maxLength={80} placeholder={t.sectorPlaceholder} />
            </label>
          </div>
          <label className="field">
            {t.note}
            <textarea className="input" name="note" maxLength={1000}></textarea>
          </label>
          <div className="nav-row">
            <Link className="clay btn ghost" href={back}>
              {t.back}
            </Link>
            <Submit pending={t.pending}>{t.submit}</Submit>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
