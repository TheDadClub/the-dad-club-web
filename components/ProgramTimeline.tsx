import { createClient } from "@supabase/supabase-js";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import SessionTicketForm from "./SessionTicketForm";
import SessionTicketNotice from "./SessionTicketNotice";
import { sessionTitle, sessionTimeZone } from "../lib/programSessions";
import { sessionInformation } from "../lib/sessionInformation";

const sessionTags: Record<number, string> = {
  1: "PREPARING",
  2: "ANTICIPATING",
  3: "SETTLING IN",
  4: "REFLECTING",
  5: "GROWING",
};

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
          : "Adelaide session dates are being planned. Leave your email and we’ll let you know when dates are confirmed."}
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

async function UpcomingSessions() {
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

  if (sessions.length === 0) {
    return <SessionUpdates />;
  }

  return (
    <>
      <p className="mt-3 leading-relaxed text-[#52645A]">
        All sessions listed here are in person. Times are local to Adelaide.
        Where ticket sales are open, you can book one seat for A$59.
      </p>

      <ul className="mt-5 space-y-3">
        {sessions.map((session) => {
          const isTicketDate = ticketSessionId === session.session_id;

          if (isTicketDate && session.seats_available === true) {
            return (
              <li key={session.session_id}>
                <SessionTicketForm session={session} />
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

export default function ProgramTimeline() {
  return (
    <section
      id="program"
      className="mx-auto max-w-7xl px-5 py-20 md:px-10 md:py-28"
    >
      <p className="mb-5 text-xs font-extrabold tracking-[0.2em] text-[#C96632] sm:text-sm">
        THE DAD CLUB PROGRAM
      </p>

      <h2 className="max-w-3xl text-4xl font-black leading-[1.08] tracking-tight md:text-6xl">
        FIVE SESSIONS.
        <br />
        ONE BIG JOURNEY.
      </h2>

      <p className="mt-7 max-w-2xl text-base leading-relaxed text-[#52645A] sm:text-lg">
        The Dad Club brings first-time dads together at five points, from
        pregnancy through to your child&apos;s second birthday. Each session
        is a chance to meet other dads, share what&apos;s going on and get
        ready for what&apos;s next. If your baby is already here, you can
        start with the three sessions after birth.
      </p>

      <div className="mt-8 max-w-2xl rounded-[24px] bg-[#E8EBDD] p-5 sm:p-7">
        <h3 className="text-xl font-black tracking-tight">Upcoming sessions</h3>
        <Suspense fallback={null}>
          <SessionTicketNotice />
        </Suspense>
        <Suspense
          fallback={
            <p className="mt-3 text-sm text-[#52645A]">Loading session dates…</p>
          }
        >
          <UpcomingSessions />
        </Suspense>
      </div>

      <div className="relative mt-14">
        <div
          aria-hidden="true"
          className="absolute bottom-8 left-6 top-8 w-[2px] bg-[#173A2C]/15 md:left-10"
        />

        <div className="space-y-6">
          {sessionInformation.map((session) => {
            const number = String(session.number).padStart(2, "0");

            return (
              <div
                key={session.slug}
                className="relative grid grid-cols-[48px_minmax(0,1fr)] gap-3 sm:gap-5 md:grid-cols-[80px_minmax(0,1fr)] md:gap-8"
              >
                <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#173A2C] text-sm font-black text-[#F4F0E5] md:h-20 md:w-20 md:text-xl">
                  {number}
                </div>

                <Link
                  href={`/sessions/${session.slug}`}
                  aria-label={`Explore ${session.title}, ${session.timing}`}
                  className="block min-w-0 rounded-[28px] border border-[#173A2C]/10 bg-[#FBF8F0] p-4 transition hover:border-[#C96632]/50 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C96632] sm:p-6 md:p-10"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-extrabold tracking-[0.14em] text-[#C96632] sm:text-sm">
                      {session.timing.toUpperCase()}
                    </p>

                    <span className="rounded-full bg-[#E8EBDD] px-4 py-2 text-[10px] font-extrabold tracking-[0.1em] text-[#173A2C]">
                      {sessionTags[session.number]}
                    </span>
                  </div>

                  <h3 className="mt-5 text-2xl font-black tracking-tight md:text-4xl">
                    {session.title}
                  </h3>

                  <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#52645A] md:text-lg">
                    {session.description}
                  </p>

                  <p className="mt-8 text-xs font-extrabold tracking-wide text-[#173A2C]">
                    EXPLORE SESSION {number} →
                  </p>
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-14 rounded-[28px] bg-[#E8EBDD] p-6 sm:p-8 md:p-12">
        <p className="text-xs font-extrabold tracking-[0.2em] text-[#C96632]">
          MORE THAN JUST FIVE SESSIONS
        </p>

        <h3 className="mt-5 max-w-2xl text-3xl font-black leading-tight md:text-4xl">
          A community that grows with you.
        </h3>

        <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#52645A] md:text-lg">
          The sessions are milestones, not the whole story. The Dad Club
          is about building connections and giving dads a place to return
          to as fatherhood changes.
        </p>
      </div>
    </section>
  );
}