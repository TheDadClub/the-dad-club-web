"use server";

import { requireAdmin } from "../../../../lib/admin";
import { validPollPresenterToken } from "../../../../lib/pollPresenter";
import { getSessionPoll } from "../../../../lib/sessionPolls";

export async function showPollResults(slug: string, room: number, token: string) {
  const { database } = await requireAdmin();
  const question = getSessionPoll(slug);
  if (process.env.SESSION_POLLS_ENABLED !== "true" || !question ||
    ![1, 2, 3].includes(room) || !validPollPresenterToken(question.slug, room, token)) {
    return { status: "invalid" } as const;
  }

  const { data, error } = await database.rpc("close_and_reveal_session_poll_room", {
    p_session_number: question.sessionNumber, p_question_key: question.key, p_room: room,
  });
  if (error) return { status: "error" } as const;
  if (data?.status !== "revealed") return { status: "unavailable" } as const;
  const counts: number[] | null = Array.isArray(data.counts)
    ? question.options.map((_, index) => Number(data.counts[index] ?? 0))
    : null;
  return { status: "revealed", question: question.question, options: question.options, counts } as const;
}
