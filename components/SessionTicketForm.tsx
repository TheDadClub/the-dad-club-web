import Turnstile from "./Turnstile";
import { displaySessionDate, sessionTitle } from "../lib/programSessions";

type SessionTicketFormProps = {
  session: {
    session_id: string;
    session_number: number;
    starts_at: string;
    ends_at: string;
    venue_name: string;
    venue_address: string;
  };
};

export default function SessionTicketForm({ session }: SessionTicketFormProps) {
  const headingId = `ticket-${session.session_id}`;

  return (
    <form
      action="/api/session-tickets/checkout"
      method="post"
      aria-labelledby={headingId}
      className="rounded-2xl border border-[#173A2C]/15 bg-[#FBF8F0] p-4 sm:p-5"
    >
      <input type="hidden" name="session_id" value={session.session_id} />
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

      <h4 id={headingId} className="font-extrabold text-[#173A2C]">
        {sessionTitle(session.session_number)}
      </h4>

      <p className="mt-2 text-sm leading-relaxed text-[#52645A]">
        <time dateTime={session.starts_at}>
          {displaySessionDate(session.starts_at)}
        </time>
        {" to "}
        <time dateTime={session.ends_at}>
          {displaySessionDate(session.ends_at)}
        </time>
        {" (Adelaide time)"}
      </p>

      <p className="mt-1 text-sm text-[#52645A]">
        {session.venue_name} · {session.venue_address}
      </p>

      <p className="mt-3 text-sm leading-relaxed text-[#52645A]">
        A$59 for one seat at this in-person session. Food and drinks can be
        purchased separately at the venue. Your seat is confirmed when payment
        is verified.
      </p>

      <div className="mt-4 space-y-2 text-sm leading-relaxed text-[#52645A]">
        <h5 className="font-extrabold text-[#173A2C]">If plans change</h5>
        <p>
          <strong>If you can’t attend:</strong> Email{" "}
          <a href="mailto:hello@thedadclub.com.au" className="underline underline-offset-2">
            hello@thedadclub.com.au
          </a>{" "}
          at least 48 hours before the session to request a transfer.
          We’ll move your ticket to another date for the same session if a
          seat is available. If we can’t offer a suitable date, we’ll
          refund your ticket in full.
        </p>
        <p>
          If you have less than 48 hours’ notice, email us as soon as you
          can. We’ll consider your request case by case.
        </p>
        <p>
          <strong>If we cancel or change the session date:</strong> You
          can choose a full refund or transfer to another available date
          for the same session.
        </p>
      </div>

      <label className="mt-4 flex items-start gap-3 text-sm leading-relaxed text-[#173A2C]">
        <input
          type="checkbox"
          name="terms_accepted"
          value="yes"
          required
          className="mt-1 size-4 shrink-0 accent-[#173A2C]"
        />
        <span>I agree to buy one A$59 ticket for the session shown above and accept the ticket terms.</span>
      </label>

      <div className="mt-4">
        <Turnstile action="purchase_checkout" />
      </div>

      <button
        type="submit"
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#173A2C] px-5 py-3 text-center text-sm font-extrabold text-[#F4F0E5] hover:bg-[#245540] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#173A2C] sm:w-auto"
      >
        Continue to checkout — A$59
      </button>
    </form>
  );
}
