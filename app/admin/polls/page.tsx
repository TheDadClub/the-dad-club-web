import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "../../../lib/admin";
import { beginningPoll, getSessionPoll, sessionPolls } from "../../../lib/sessionPolls";
import { displaySessionDate, sessionTypes } from "../../../lib/programSessions";
import { pollPresenterLink } from "../../../lib/pollPresenter";
import { manageSessionPoll } from "./actions";

type SearchParams = Promise<{ status?: string; session?: string }>;
const button = "min-h-12 rounded-full bg-[#173A2C] px-5 py-3 font-bold text-[#F4F0E5]";

async function PollControls({ searchParams }: { searchParams: SearchParams }) {
  const { database } = await requireAdmin();
  if (process.env.SESSION_POLLS_ENABLED !== "true") return <p>The poll pilot is switched off.</p>;
  const { status, session } = await searchParams;
  const selected = getSessionPoll(session ?? "") ?? beginningPoll;
  const titleFor = (number: number) => number === 4 ? "One Year In" : sessionTypes.find((item) => item.number === number)?.title;

  const { data: sessions, error } = await database.from("program_sessions")
    .select("id,starts_at,venue_name,session_polls(id,room,scheduled_room,status,closes_at)")
    .eq("session_number", selected.sessionNumber).eq("status", "published")
    .eq("session_polls.question_key", selected.key)
    .order("starts_at", { ascending: false }).limit(30);
  if (error) return <p role="alert">Couldn’t load the deliveries. Check that the poll migration has been applied.</p>;

  async function renderCard(session: { id: string; title: string }, poll?: {
    id: string; room: number | null; scheduled_room: number; status: string; closes_at: string;
  }) {
    const snapshot = poll?.status === "revealed"
      ? await database.rpc("get_session_poll_snapshot", { p_id: poll.id })
      : null;
    const operation = !poll ? "create" : ({ draft: "open", open: "close", closed: "reveal" } as Record<string, string>)[poll.status];

    const feedback = await database.rpc("get_session_qr_feedback_summary", { p_session_id: session.id });
    const room = poll?.room ?? poll?.scheduled_room;
    const url = room ? `/poll/${selected.slug}${room === 1 ? "" : `?room=${room}`}` : null;

    return (
      <section key={session.id} className="space-y-3 rounded-2xl border border-[#173A2C]/20 bg-[#FBF8F0] p-5">
        <h2 className="text-xl font-bold">{session.title}</h2>
        {poll && <>{url && <p><Link className="underline" href={url} prefetch={false}>Open participant link · Room {room}</Link></p>}
          <p>Status: {poll.status === "draft" ? `Scheduled for Room ${room}` : poll.status}</p>
          {poll.status === "open" && <p>Voting expires {displaySessionDate(poll.closes_at)} unless you close it first.</p>}</>}
        {operation && (
          <form action={manageSessionPoll}>
            <input type="hidden" name="session" value={selected.slug} />
            <input type="hidden" name="id" value={poll?.id ?? session.id} />
            {operation === "open" && <label className="mr-3 inline-block">Room{" "}
              <select name="room" defaultValue={room ?? 1} className="rounded-lg border p-2">
                <option value="1">Room 1 (standard deck)</option><option value="2">Room 2</option><option value="3">Room 3</option>
              </select>
            </label>}
            {operation === "open" && <button className={button + " mr-2"} name="operation" value="schedule">Save scheduled room</button>}
            <button className={button} name="operation" value={operation}>
              {({ create: "Create poll", open: "Open voting now", close: "Close voting", reveal: "Reveal results" } as Record<string, string>)[operation]}
            </button>
          </form>
        )}
        {feedback?.data && <p>Session feedback: {feedback.data.average}/5 from {feedback.data.responses} responses.</p>}
        {snapshot?.error ? <p role="alert">Couldn’t load results.</p> : snapshot && (
          Array.isArray(snapshot.data) ? (
            <ul className="space-y-2">
              {selected.options.map((option, index) => <li key={option}>{option}: <strong>{snapshot.data[index]}</strong></li>)}
            </ul>
          ) : <p>Group results are hidden to protect participant privacy.</p>
        )}
      </section>
    );
  }

  const cards = await Promise.all((sessions ?? []).map((session) => renderCard({
    id: session.id, title: `${displaySessionDate(session.starts_at)} · ${session.venue_name}`,
  }, session.session_polls[0])));

  return (
    <>
      <nav aria-label="Choose a session" className="flex flex-wrap gap-4">
        {sessionPolls.map((poll) => <Link key={poll.slug} href={`/admin/polls?session=${poll.slug}`} aria-current={selected.slug === poll.slug ? "page" : undefined} className="underline">{titleFor(poll.sessionNumber)}</Link>)}
      </nav>
      <p className="font-bold">{selected.question}</p>
      {status === "updated" && <p role="status">Poll updated.</p>}
      {status === "occupied" && <p role="alert">That room already has a poll open. Close it first or use a different room and its matching link.</p>}
      {status === "retry" && <p role="alert">Couldn’t make that change. Check the current poll status and try again.</p>}
      <p>Voting opens at the scheduled start in the room saved for this delivery. Use the matching presentation. Use Open voting now if you need to start early. Closing is final. Results are only visible here after you reveal them and the privacy checks pass. Two votes are enough for results when both participants opt in under the current small-group consent wording.</p>
      <Link className="underline" href={`/poll/${selected.slug}`} prefetch={false}>Open participant page</Link>
      <details className="space-y-3">
        <summary className="cursor-pointer underline">Permanent PowerPoint presenter links</summary>
        <p className="text-sm">Add the matching room link to your presenter deck once. Sign in before the session. Clicking the slide button closes the poll that is open for this session and room.</p>
        {[1, 2, 3].map((room) => (
          <label key={room} className="block text-sm">Room {room}
            <input readOnly value={pollPresenterLink(selected.slug, room)}
              className="block w-full rounded-md border px-2 py-1" />
          </label>
        ))}
      </details>
      {cards.length ? cards : <p>No published deliveries for this session.</p>}
    </>
  );
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-6 text-[#173A2C]">
      <h1 className="text-3xl font-black">Session polls</h1>
      <Suspense fallback={<p>Loading polls…</p>}><PollControls searchParams={searchParams} /></Suspense>
    </main>
  );
}
