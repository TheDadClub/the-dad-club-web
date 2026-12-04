import { Suspense } from "react";
import PresenterResults from "./PresenterResults";
import { getSessionPoll } from "../../../../lib/sessionPolls";
import { notFound } from "next/navigation";

export const metadata = {
  title: "Poll results | The Dad Club",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ room?: string | string[] }> };

async function Results({ params, searchParams }: Props) {
  const { slug } = await params;
  const { room = "1" } = await searchParams;
  if (!getSessionPoll(slug) || (room !== "1" && room !== "2" && room !== "3")) notFound();
  return <PresenterResults slug={slug} room={Number(room)} />;
}

export default function Page(props: Props) {
  return <main className="min-h-screen bg-[#F4F0E5] text-[#173A2C]">
    <div className="mx-auto max-w-4xl space-y-8 p-8">
      <p className="text-lg font-bold uppercase">The Dad Club · Poll results</p>
      <Suspense fallback={<p>Opening poll results…</p>}><Results {...props} /></Suspense>
      <p>Switch back to PowerPoint to continue.</p>
    </div>
  </main>;
}
