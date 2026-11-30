import { ActionForm } from "@/components/action-form";
import { proposals } from "@/lib/i18n/messages/proposals";
import { LogoNotice } from "@/components/logo-notice";
import { booking } from "@/lib/i18n/messages/booking";
import { getMessages } from "@/lib/i18n/server";
import { BookingAside, Stepper } from "@/components/booking";
import { PageHead } from "@/components/ui";
import { billableMinutesPerDay } from "@/lib/pricing";
import { upcomingEvents } from "@/lib/queries";
import { saveEvent } from "../../actions";
import { loadDraft, reachedStep } from "../data";
import { EventPicker } from "./picker";

export async function generateMetadata() {
  return { title: (await getMessages(booking)).meta.event };
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ajoute?: string }> }) {
  const { id } = await params;
  const { ajoute } = await searchParams;
  const d = await loadDraft(id, "evenement");
  // salons publiés, plus ceux que l'entreprise a proposés et qui attendent la validation de l'équipe
  const events = await upcomingEvents(d.db, { includePendingFor: d.company.id });
  if (d.event && !events.some((e) => e.id === d.event!.id)) {
    events.unshift(...(await upcomingEvents(d.db, { from: d.event.startsOn, includePendingFor: d.company.id })).filter((e) => e.id === d.event!.id));
  }
  const pr = await getMessages(proposals);
  const m = await getMessages(booking);
  return (
    <>
      <PageHead label={m.head.label} title={m.head.title}>
        {m.head.lead}
      </PageHead>
      <Stepper id={id} current={1} reached={reachedStep(d)} />
      <div className="layout">
        <section className="clay main">
          {ajoute && <p className="note ok">{pr.added}</p>}
          <p className="note info">{m.onBehalf(d.company.name)}</p>
          <ActionForm action={saveEvent.bind(null, id)} className="stack" style={{ gap: 18 }}>
            <EventPicker
              events={events}
              proposeHref={`/entreprise/evenements/proposer?reservation=${id}`}
              initial={{
                eventId: d.event?.id ?? null,
                days: d.booking.days,
                startTime: d.booking.startTime,
                endTime: d.booking.endTime,
                stand: d.booking.stand ?? "",
              }}
            />
          </ActionForm>
          <LogoNotice />
        </section>
        <BookingAside
          event={d.event}
          stand={d.booking.stand}
          days={d.booking.days.length}
          minutesPerDay={d.event ? billableMinutesPerDay(d.booking.startTime, d.booking.endTime) : 0}
          startTime={d.booking.startTime}
          endTime={d.booking.endTime}
          people={d.quote.people}
          companyName={d.company.name}
          quote={d.positions.length ? d.quote : null}
        />
      </div>
    </>
  );
}
