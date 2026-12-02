import Turnstile from "./Turnstile";
import { sessionTimeZone, sessionTitle } from "../lib/programSessions";

type SessionTicketFormProps = {
  sessionSlug?: string;
  session: {
    session_id: string;
    session_number: number;
    starts_at: string;
    ends_at: string;
    venue_name: string;
    venue_address: string;
  };
};

const dateFormat = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "full",
  timeZone: sessionTimeZone,
});

const timeFormat = new Intl.DateTimeFormat("en-AU", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: sessionTimeZone,
});

export default function SessionTicketForm({ session, sessionSlug }: SessionTicketFormProps) {
  const headingId = `ticket-${session.session_id}`;
  const start = new Date(session.starts_at);
  const end = new Date(session.ends_at);
  const startDate = dateFormat.format(start);
  const endDate = dateFormat.format(end);

  return (
    <form
      action="/api/session-tickets/checkout"
      method="post"
      aria-labelledby={headingId}
      className="rounded-2xl border border-[#173A2C]/15 bg-[#FBF8F0] p-5 sm:p-6"
    >
      <input type="hidden" name="session_id" value={session.session_id} />
      {sessionSlug && <input type="hidden" name="session_slug" value={sessionSlug} />}
      <input type="hidden" name="terms_version" value="session-ticket-v1" />
      <input
        type="hidden"
        name="reviewed_session"
        value={JSON.stringify({
          session_number: session.session_number,
          starts_at: session.starts_at,
          ends_at: session.ends_at,
          venue_name: session.venue_name,
          venue_address: session.venue_address,
        })}
      />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <h4 id={headingId} className="text-2xl font-black tracking-tight">
          {sessionTitle(session.session_number)}
        </h4>
        <span className="rounded-full bg-[#E8EBDD] px-3 py-1 text-sm font-extrabold">
          A$59 per person
        </span>
      </div>

      <p className="mt-3 font-bold">
        <time dateTime={session.starts_at}>{startDate}</time>
      </p>
      <p className="mt-1 text-sm text-[#52645A]">
        <time dateTime={session.starts_at}>{timeFormat.format(start)}</time>
        {" – "}
        <time dateTime={session.ends_at}>
          {endDate === startDate
            ? timeFormat.format(end)
            : `${endDate}, ${timeFormat.format(end)}`}
        </time>
        {" · Adelaide time"}
      </p>

      <p className="mt-3 text-sm leading-relaxed text-[#52645A]">
        <strong className="text-[#173A2C]">{session.venue_name}</strong>
        <br />
        {session.venue_address}
      </p>
      <p className="mt-2 text-sm text-[#52645A]">
        Food and drinks available separately.
      </p>

      <details className="mt-5 text-sm leading-relaxed text-[#52645A]">
        <summary className="cursor-pointer font-bold text-[#173A2C] underline underline-offset-4">
          Ticket terms and cancellations
        </summary>
        <div className="mt-3 space-y-3">
          <p>Your A$59 ticket confirms one seat once payment is verified.</p>
          <p>
            If you can’t attend, email{" "}
            <a href="mailto:hello@thedadclub.com.au" className="underline">
              hello@thedadclub.com.au
            </a>{" "}
            at least 48 hours before the session. We’ll transfer your ticket
            to another available date for the same session, or refund it in
            full if we can’t offer a suitable date. With less than 48 hours’
            notice, we’ll consider your request case by case.
          </p>
          <p>
            If we cancel or change the date, you can choose a full refund
            or a transfer to another available date for the same session.
          </p>
        </div>
      </details>

      <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed">
        <input
          type="checkbox"
          name="terms_accepted"
          value="yes"
          required
          className="mt-1 size-4 shrink-0 accent-[#173A2C]"
        />
        <span>I’ve checked the date and accept the ticket terms.</span>
      </label>

      <div className="mt-4">
        <Turnstile action="purchase_checkout" />
      </div>

      <button
        type="submit"
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#173A2C] px-5 py-3 text-center text-sm font-extrabold text-[#F4F0E5] hover:bg-[#245540] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#173A2C] sm:w-auto"
      >
        Book this session — A$59 →
      </button>
    </form>
  );
}
