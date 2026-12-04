import Link from "next/link";
import { notFound } from "next/navigation";
import { getSessionInformation } from "../../../lib/sessionInformation";
import { getSessionPoll, sessionPolls } from "../../../lib/sessionPolls";

export function generateStaticParams() {
  return sessionPolls.map(({ slug }) => ({ slug }));
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const poll = getSessionPoll(slug);
  const session = getSessionInformation(slug);
  if (!poll || !session) notFound();
  return <div className="min-h-screen bg-[#F4F0E5] text-[#173A2C] [color-scheme:light]"><main className="mx-auto max-w-2xl space-y-6 p-6 text-[#173A2C]">
    <p className="font-bold uppercase">The Dad Club · Session resources</p>
    <h1 className="text-3xl font-black">{session.number === 4 ? "One Year In" : session.title}</h1>
    <p>{session.purpose}</p>
    <div className="space-y-3">
      <a download className="inline-block rounded-full bg-[#173A2C] px-5 py-3 font-bold text-white"
        href={`/worksheets/Dad_Club_S0${session.number}_Participant_Worksheet_Fillable.pdf`}>
        Download fillable worksheet (PDF)
      </a>
      <p>Tap the answer boxes to type, then save a copy on your device. If the browser preview won’t let you type, open the saved PDF in an app that supports PDF forms.</p>
      <a download className="inline-block underline"
        href={`/worksheets/Dad_Club_S0${session.number}_Participant_Worksheet.pdf`}>
        Download print worksheet (PDF)
      </a>
    </div>
    <h2 className="text-xl font-bold">Topics to revisit</h2>
    <ul className="list-disc space-y-2 pl-6">{session.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
    <h2 className="text-xl font-bold">Take a moment to reflect</h2>
    <p>What stood out? What is one small thing you could do this week? Who could help you take that step?</p>
    <p>Use the worksheet or your own notes. Nothing is submitted on this page.</p>
    <Link href="/support" className="underline">Find support</Link>
  </main></div>;
}
