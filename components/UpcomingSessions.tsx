import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import SessionTicketForm from "./SessionTicketForm";
import SessionTicketNotice from "./SessionTicketNotice";
import { sessionTitle, sessionTimeZone } from "../lib/programSessions";

type UpcomingSession = {
  session_id: string;
  session_number: number;
  starts_at: string;
  ends_at: string;
  venue_name: string;
  venue_address: string;
  seats_available?: boolean;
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

function SessionUpdates({ unavailable = false }: { unavailable?: boolean }) {
  return (
    <>
      <p className="mt-3 leading-relaxed text-[#52645A]">
        {unavailable
          ? "We couldn’t load the session dates just now. Try again shortly, or leave your email for updates."
          : "There are no upcoming dates to show yet. Leave your email and we’ll let you know when dates are confirmed."}
      </p>
      <Link
        href="/join"
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#173A2C] px-5 py-3 text-center text-sm font-extrabold text-[#F4F0E5] transition hover:bg-[#245540] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#173A2C] sm:w-auto"
      >
        Get session updates <span aria-hidden="true">→</span>
      </Link>
    </>
  );
}

async function UpcomingSessionList({
  sessionNumber,
  sessionSlug,
}: {
  sessionNumber?: number;
  sessionSlug?: string;
}) {
  await connection();

  const ticketSessionId =
    process.env.SESSION_TICKET_CHECKOUT_ENABLED === "true"
      ? process.env.SESSION_TICKET_LIVE_SESSION_ID?.trim()
      : undefined;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return <SessionUpdates unavailable />;
  }

  let sessions: UpcomingSession[];

  try {
    const database = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    });

    const { data, error } = await database.rpc(
      ticketSessionId
        ? "list_upcoming_duke_ticket_availability"
        : "list_upcoming_duke_sessions",
    );

    if (error) {
      console.error("Upcoming sessions lookup failed:", error.code);
      return <SessionUpdates unavailable />;
    }

    sessions = (data ?? []) as UpcomingSession[];
  } catch {
    console.error("Upcoming sessions lookup failed.");
    return <SessionUpdates unavailable />;
  }

  if (sessionNumber !== undefined) {
    sessions = sessions.filter((session) => session.session_number === sessionNumber);
  }

  if (sessions.length === 0) {
    return <SessionUpdates />;
  }

  return (
    <>
      <p className="mt-3 leading-relaxed text-[#52645A]">
        In person · Adelaide time
      </p>

      <ul className="mt-5 space-y-3">
        {sessions.map((session) => {
          const isTicketDate = ticketSessionId === session.session_id;

          if (isTicketDate && session.seats_available === true) {
            return (
              <li key={session.session_id}>
                <SessionTicketForm session={session} sessionSlug={sessionSlug} />
              </li>
            );
          }

          const start = new Date(session.starts_at);
          const end = new Date(session.ends_at);

          return (
            <li
              key={session.session_id}
              className="rounded-2xl bg-[#FBF8F0] p-4 sm:p-5"
            >
              <h4 className="font-extrabold">
                {sessionTitle(session.session_number)}
              </h4>
              <p className="mt-1 font-semibold">
                <time dateTime={session.starts_at}>{dateFormat.format(start)}</time>
              </p>
              <p className="mt-1 text-sm text-[#52645A]">
                <time dateTime={session.starts_at}>{timeFormat.format(start)}</time>
                {" – "}
                <time dateTime={session.ends_at}>
                  {dateFormat.format(start) === dateFormat.format(end)
                    ? timeFormat.format(end)
                    : `${dateFormat.format(end)}, ${timeFormat.format(end)}`}
                </time>
              </p>
              <p className="mt-2 text-sm text-[#52645A]">
                {session.venue_name} · {session.venue_address}
              </p>
              {isTicketDate && session.seats_available === false && (
                <p className="mt-3 text-sm font-extrabold">Sold out</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function UpcomingSessions({
  heading = "Upcoming sessions",
  sessionNumber,
  sessionSlug,
}: {
  heading?: string;
  sessionNumber?: number;
  sessionSlug?: string;
}) {
  return (
    <div id="upcoming-dates" className="mt-8 max-w-2xl scroll-mt-6 rounded-[24px] bg-[#E8EBDD] p-5 sm:p-7">
      <h3 className="text-xl font-black tracking-tight">{heading}</h3>
      <Suspense fallback={null}>
        <SessionTicketNotice />
      </Suspense>
      <Suspense
        fallback={
          <p className="mt-3 text-sm text-[#52645A]">Loading session dates…</p>
        }
      >
        <UpcomingSessionList sessionNumber={sessionNumber} sessionSlug={sessionSlug} />
      </Suspense>
    </div>
  );
}
