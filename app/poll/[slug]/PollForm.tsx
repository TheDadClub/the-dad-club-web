"use client";

import { useActionState } from "react";
import { submitPollVote, type PollState } from "./actions";

export default function PollForm({ slug, room, rehearsal, pollId, question, options }: {
  slug: string; room: number; rehearsal: boolean; pollId: string; question: string; options: readonly string[];
}) {
  const [state, action, pending] = useActionState<PollState, FormData>(
    submitPollVote.bind(null, slug, room, rehearsal, pollId), { status: "ready" },
  );
  if (state.status === "complete" || state.status === "closed") return <p role="status">{state.message}</p>;

  return (
    <form action={action} className="space-y-5">
      {state.message && <p role="alert">{state.message}</p>}
      <fieldset className="space-y-3" disabled={pending}>
        <legend className="mb-3 text-xl font-bold">{question}</legend>
        {options.map((option, index) => (
          <label key={option} className="flex min-h-12 items-center gap-3 rounded-xl border border-[#173A2C]/30 p-3">
            <input type="radio" name="choice" value={index + 1} required />
            {option}
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-12 items-center gap-3">
        <input type="checkbox" name="showInSession" value="yes" className="h-5 w-5 shrink-0" />
        <span>Include my answer in the group results shown in this session. Results show totals without names. With as few as two responses, others may work out which answer was mine.</span>
      </label>
      <button type="submit" className="min-h-12 rounded-full bg-[#173A2C] px-6 py-3 font-bold text-[#F4F0E5] disabled:opacity-60" disabled={pending}>
        {pending ? "Submitting…" : "Submit vote"}
      </button>
    </form>
  );
}
