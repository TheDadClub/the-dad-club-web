"use client";

import { useEffect, useState } from "react";
import { showPollResults } from "./actions";

type Result = Awaited<ReturnType<typeof showPollResults>>;

export default function PresenterResults({ slug, room }: { slug: string; room: number }) {
  const [result, setResult] = useState<Result>();
  useEffect(() => {
    const token = window.location.hash.slice(1);
    let active = true;
    void showPollResults(slug, room, token)
      .then((data) => { if (active) setResult(data); })
      .catch(() => { if (active) setResult({ status: "error" }); });
    return () => { active = false; };
  }, [slug, room]);

  if (result?.status === "revealed") {
    const { question, options, counts } = result;
    const total = counts?.reduce((sum, count) => sum + count, 0) ?? 0;
    return <>
      <h1 className="text-4xl font-black">{question}</h1>
      {counts && total > 0 ? <ul className="space-y-4">{options.map((option, i) => (
        <li key={option} className="space-y-1">
          <p className="flex justify-between gap-4 text-xl"><span>{option}</span><strong>{counts[i]}</strong></p>
          <div aria-hidden="true" className="h-3 rounded-full bg-[#E8EBDD]">
            <div className="h-full rounded-full bg-[#173A2C]" style={{ width: `${100 * counts[i] / total}%` }} />
          </div>
        </li>
      ))}</ul> : <p className="text-xl">Voting is closed. The group results are hidden to protect participant privacy.</p>}
    </>;
  }
  const messages = {
    signin: "Sign in to the facilitator area in this browser, then reopen the PowerPoint link.",
    invalid: "This presenter link is invalid. Copy the permanent link for this session and room from Admin → Polls.",
    unavailable: "No poll is available for this session and room. Check that voting is open and you’re assigned to this delivery.",
    error: "The results couldn’t load. Check your connection and reload this window.",
  };
  return <p role="status" className="text-xl">{result ? messages[result.status] : "Opening poll results…"}</p>;
}
