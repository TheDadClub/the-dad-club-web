"use client";

import { useActionState } from "react";
import { interactWithPoll, type PollState } from "./actions";

const button = "min-h-12 rounded-full bg-[#173A2C] px-6 py-3 font-bold text-[#F4F0E5] disabled:opacity-60";

export default function PollForm({ slug, question, options }: {
  slug: string; question: string; options: readonly string[];
}) {
  const [state, action, pending] = useActionState<PollState, FormData>(
    interactWithPoll.bind(null, slug), { status: "join" },
  );
  if (state.status === "complete") return <p role="status">{state.message}</p>;

  return (
    <form key={state.status} action={action} className="space-y-5">
      {state.message && <p role="alert">{state.message}</p>}
      {state.status === "choose" ? (
        <fieldset className="space-y-3">
          <legend className="mb-3 text-xl font-bold">{question}</legend>
          <input type="hidden" name="code" value={state.code} />
          {options.map((option, index) => (
            <label key={option} className="flex min-h-12 items-center gap-3 rounded-xl border border-[#173A2C]/30 p-3">
              <input type="radio" name="choice" value={index + 1} required />
              {option}
            </label>
          ))}
        </fieldset>
      ) : (
        <label className="block font-bold">
          Group code
          <input name="code" required minLength={10} maxLength={10}
            autoCapitalize="none" autoComplete="off" spellCheck={false}
            className="mt-2 block min-h-12 w-full rounded-xl border border-[#173A2C]/30 px-3 font-mono" />
        </label>
      )}
      <button type="submit" className={button} disabled={pending}>
        {pending ? "Please wait…" : state.status === "choose" ? "Submit vote" : "Join poll"}
      </button>
    </form>
  );
}
