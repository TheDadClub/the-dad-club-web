import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getSessionInformation } from "../../../lib/sessionInformation";
import { getSessionPoll } from "../../../lib/sessionPolls";
import PollForm from "./PollForm";

export const metadata = { title: "Session poll | The Dad Club", robots: { index: false, follow: false } };

async function PollContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const poll = getSessionPoll(slug);
  const session = getSessionInformation(slug);
  if (!poll || !session || process.env.SESSION_POLLS_ENABLED !== "true") notFound();

  return (
    <main className="mx-auto max-w-lg space-y-6 p-6">
      <p className="font-bold uppercase tracking-wider">The Dad Club · Live poll</p>
      <h1 className="text-3xl font-black">{session.title}</h1>
      <p>Your facilitator has the group code. Taking part is optional. We don’t ask for your name or email.</p>
      <PollForm slug={slug} question={poll.question} options={poll.options} />
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C]"><Suspense fallback={<p className="p-6">Loading poll…</p>}><PollContent params={params} /></Suspense></div>;
}
