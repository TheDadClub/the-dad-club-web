"use client";

import { useActionState } from "react";
import { submitFeedback } from "./actions";

export default function FeedbackForm({ slug, delivery }: { slug: string; delivery: string }) {
  const [state, action, pending] = useActionState(submitFeedback.bind(null, slug, delivery), "");
  if (state === "accepted" || state === "duplicate") return <p role="status">{state === "accepted" ? "Thanks for your feedback." : "This browser has already submitted feedback for this session."}</p>;
  if (state === "unavailable") return <p role="status">Feedback is no longer open for this session.</p>;
  return <form action={action} className="space-y-4">
    {state && <p role="alert">Couldn’t submit your feedback. Please try again.</p>}
    <fieldset className="space-y-2" disabled={pending}>
      <legend className="mb-3 text-xl font-bold">How useful was this session for you?</legend>
      {["Not at all useful","Slightly useful","Moderately useful","Very useful","Extremely useful"].map((label, i) =>
        <label key={label} className="flex min-h-12 items-center gap-3 rounded-lg border p-3">
          <input type="radio" name="rating" value={i + 1} required />{label}
        </label>)}
    </fieldset>
    <button className="rounded-full bg-[#173A2C] px-5 py-3 font-bold text-white disabled:opacity-60" disabled={pending}>
      {pending ? "Sending…" : "Submit feedback"}
    </button>
  </form>;
}
