import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSessionInformation } from "../../../lib/sessionInformation";
import { getSessionPoll } from "../../../lib/sessionPolls";
import { createAdminDatabase } from "../../../lib/admin";
import PollForm from "./PollForm";

export const metadata = { title: "Session poll | The Dad Club", robots: { index: false, follow: false } };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ room?: string | string[]; rehearsal?: string | string[] }> };

async function PollContent({ params, searchParams }: Props) {
  await connection();
  const { slug } = await params;
  const poll = getSessionPoll(slug);
  const session = getSessionInformation(slug);
  if (!poll || !session || process.env.SESSION_POLLS_ENABLED !== "true") notFound();

  const query = await searchParams;
  if (query.room !== undefined && query.room !== "1" && query.room !== "2" && query.room !== "3") notFound();
  if (query.rehearsal !== undefined && query.rehearsal !== "1") notFound();
  const room = Number(query.room ?? "1");
  const rehearsal = query.rehearsal === "1";
  const { data: pollId, error } = await createAdminDatabase().rpc("resolve_session_poll_room", {
    p_session_number: poll.sessionNumber, p_question_key: poll.key, p_room: room, p_rehearsal: rehearsal,
  });

  return (
    <main className="mx-auto max-w-lg space-y-6 p-6">
      <p className="font-bold uppercase tracking-wider">The Dad Club · Live poll</p>
      <h1 className="text-3xl font-black">{session.number === 4 ? "One Year In" : session.title}</h1>
      <p>Taking part is optional. We don’t ask for your name or email.</p>
      {rehearsal && <p className="font-bold">Rehearsal · Room {room}</p>}
      {error ? <p role="alert">Voting is temporarily unavailable. Please reload to try again.</p> : typeof pollId === "string" ? (
        <PollForm key={pollId} slug={slug} room={room} rehearsal={rehearsal} pollId={pollId} question={poll.question} options={poll.options} />
      ) : <p role="status">Voting isn’t open right now. Reload when your facilitator opens it.</p>}
    </main>
  );
}

export default function Page(props: Props) {
  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C]"><Suspense fallback={<p className="p-6">Loading poll…</p>}><PollContent {...props} /></Suspense></div>;
}
