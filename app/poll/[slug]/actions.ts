"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminDatabase } from "../../../lib/admin";
import { getSessionPoll, pollIdPattern } from "../../../lib/sessionPolls";

export type PollState = { status: "ready" | "retry" | "closed" | "complete"; message?: string };

export async function submitPollVote(
  slug: string, room: number, rehearsal: boolean, pollId: string,
  _previous: PollState, form: FormData,
): Promise<PollState> {
  const poll = getSessionPoll(slug);
  const closed: PollState = { status: "closed", message: "This poll is no longer open. Reload the page to check for a new poll." };
  const retry: PollState = { status: "retry", message: "We couldn’t submit your vote. Please try again." };
  if (!poll || process.env.SESSION_POLLS_ENABLED !== "true" || !pollIdPattern.test(pollId)) return closed;
  const option = form.get("choice");
  if (typeof option !== "string" || !/^[1-7]$/.test(option) || Number(option) > poll.options.length) return retry;
  try {
    const database = createAdminDatabase();
    const live = await database.rpc("resolve_session_poll_room", {
      p_session_number: poll.sessionNumber, p_question_key: poll.key, p_room: room, p_rehearsal: rehearsal,
    });
    if (live.error) return retry;
    if (live.data !== pollId) return closed;
    const { data: group, error: groupError } = await database.from("session_polls")
      .select("group_code").eq("id", pollId).single();
    if (groupError || !group) return retry;

    const jar = await cookies();
    const key = `dc_poll_${pollId}`;
    let receipt = jar.get(key)?.value;
    if (!receipt || !/^[0-9a-f]{64}$/.test(receipt)) {
      receipt = randomBytes(32).toString("hex");
      jar.set(key, receipt, {
        httpOnly: true, secure: process.env.NODE_ENV === "production",
        sameSite: "lax", path: `/poll/${slug}`, maxAge: 4 * 60 * 60,
      });
    }
    const { data, error } = await database.rpc("cast_session_poll_vote_with_small_group_consent", {
      p_session_number: poll.sessionNumber, p_question_key: poll.key, p_code: group.group_code,
      p_choice: Number(option),
      p_show_in_session: form.get("showInSession") === "yes",
      p_token_hash: createHash("sha256").update(`${pollId}:${receipt}`).digest("hex"),
    });
    if (error) return retry;
    if (data === "accepted" || data === "already_voted") {
      return { status: "complete", message: data === "accepted" ? "Thanks. Your vote was counted." : "This browser has already voted." };
    }
    return closed;
  } catch {
    return retry;
  }
}
