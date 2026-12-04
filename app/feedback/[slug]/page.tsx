import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { createAdminDatabase } from "../../../lib/admin";
import { getSessionInformation } from "../../../lib/sessionInformation";
import { getSessionPoll } from "../../../lib/sessionPolls";
import FeedbackForm from "./FeedbackForm";

export const metadata = { title: "Session feedback | The Dad Club", robots: { index: false, follow: false } };
type Props = { params: Promise<{ slug: string }> };

async function Content({ params }: Props) {
  await connection();
  const { slug } = await params;
  const poll = getSessionPoll(slug);
  const session = getSessionInformation(slug);
  if (!poll || !session) notFound();
  const { data, error } = await createAdminDatabase().rpc("resolve_session_qr_feedback", { p_session_number: session.number });
  return <main className="mx-auto max-w-lg space-y-6 p-6 text-[#173A2C]">
    <p className="font-bold uppercase">The Dad Club · Session feedback</p>
    <h1 className="text-3xl font-black">{session.number === 4 ? "One Year In" : session.title}</h1>
    <p>Feedback is optional and helps us improve the program. We don’t ask for your name or email. This is not research.</p>
    {error ? <p role="alert">Feedback is temporarily unavailable. Please try again later.</p> : typeof data === "string" ? (
      <FeedbackForm key={data} slug={slug} delivery={data} />
    ) : <p role="status">Feedback isn’t open right now. It opens at the scheduled start and stays available for 24 hours after the session finishes.</p>}
  </main>;
}

export default function Page(props: Props) {
  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C] [color-scheme:light]"><Suspense fallback={<p className="p-6">Loading session feedback…</p>}><Content {...props} /></Suspense></div>;
}
