import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "../../../lib/admin";
import { beginningPoll } from "../../../lib/sessionPolls";
import { displaySessionDate } from "../../../lib/programSessions";
import { manageSessionPoll } from "./actions";

type SearchParams = Promise<{ status?: string }>;
const button = "min-h-12 rounded-full bg-[#173A2C] px-5 py-3 font-bold text-[#F4F0E5]";

async function PollControls({ searchParams }: { searchParams: SearchParams }) {
  const { database } = await requireAdmin();
  if (process.env.SESSION_POLLS_ENABLED !== "true") return <p>The poll pilot is switched off.</p>;
  const { status } = await searchParams;

  const { data: sessions, error } = await database.from("program_sessions")
    .select("id,starts_at,venue_name,session_polls(id,group_code,status,closes_at)")
    .eq("session_number", beginningPoll.sessionNumber).eq("status", "published")
    .eq("session_polls.question_key", beginningPoll.key)
    .order("starts_at", { ascending: false }).limit(30);
  if (error) return <p role="alert">Couldn’t load the deliveries. Check that the poll migration has been applied.</p>;

  const cards = await Promise.all((sessions ?? []).map(async (session) => {
    const poll = session.session_polls[0];
    const snapshot = poll?.status === "revealed"
      ? await database.rpc("get_session_poll_snapshot", { p_id: poll.id })
      : null;
    const operation = !poll ? "create" : ({ draft: "open", open: "close", closed: "reveal" } as Record<string, string>)[poll.status];

    return (
      <section key={session.id} className="space-y-3 rounded-2xl border border-[#173A2C]/20 bg-[#FBF8F0] p-5">
        <h2 className="text-xl font-bold">{displaySessionDate(session.starts_at)} · {session.venue_name}</h2>
        {poll && <><p>Group code: <strong className="font-mono">{poll.group_code.toUpperCase()}</strong></p>
          <p>Status: {poll.status}</p>
          {poll.status === "open" && <p>Voting expires {displaySessionDate(poll.closes_at)} unless you close it first.</p>}</>}
        {operation && (
          <form action={manageSessionPoll}>
            <input type="hidden" name="id" value={poll?.id ?? session.id} />
            <button className={button} name="operation" value={operation}>
              {({ create: "Create poll", open: "Open voting", close: "Close voting", reveal: "Reveal results" } as Record<string, string>)[operation]}
            </button>
          </form>
        )}
        {snapshot?.error ? <p role="alert">Couldn’t load results.</p> : snapshot && (
          Array.isArray(snapshot.data) ? (
            <ul className="space-y-2">
              {beginningPoll.options.map((option, index) => <li key={option}>{option}: <strong>{snapshot.data[index]}</strong></li>)}
            </ul>
          ) : <p>Results are hidden to protect the privacy of this group.</p>
        )}
      </section>
    );
  }));

  return (
    <>
      {status === "updated" && <p role="status">Poll updated.</p>}
      {status === "retry" && <p role="alert">Couldn’t make that change. Check the current poll status and try again.</p>}
      <p>Open voting when the group is ready. Closing is final. Results are only visible here after you reveal them and the privacy checks pass.</p>
      <Link className="underline" href="/poll/the-beginning">Open participant page</Link>
      {cards.length ? cards : <p>No published deliveries for The Beginning.</p>}
    </>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-6 text-[#173A2C]">
      <h1 className="text-3xl font-black">Session polls · The Beginning</h1>
      <p className="font-bold">{beginningPoll.question}</p>
      <Suspense fallback={<p>Loading polls…</p>}><PollControls searchParams={searchParams} /></Suspense>
    </main>
  );
}
