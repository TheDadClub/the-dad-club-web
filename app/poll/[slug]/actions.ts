"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminDatabase } from "../../../lib/admin";
import { getSessionPoll, groupCodePattern } from "../../../lib/sessionPolls";

export type PollState = { status: "join" | "choose" | "complete"; code?: string; message?: string };

export async function interactWithPoll(
  slug: string, previous: PollState, form: FormData,
): Promise<PollState> {
  const poll = getSessionPoll(slug);
  if (!poll || process.env.SESSION_POLLS_ENABLED !== "true") return { status: "join" };

  const input = form.get("code");
  const code = typeof input === "string" ? input.trim().toLowerCase() : "";
  const unavailable: PollState = {
    status: "join", message: "That group’s poll isn’t open. Check the code with your facilitator.",
  };
  if (!groupCodePattern.test(code)) return unavailable;

  try {
    const database = createAdminDatabase();
    const cookieJar = await cookies();
    // The cookie is scoped to this group and expires shortly after the poll window.
    const cookieName = `dc_poll_${code}`;
    const receipt = cookieJar.get(cookieName)?.value;
    const option = form.get("choice");

    if (option === null) {
      const { data, error } = await database
        .from("session_polls")
        .select("status,closes_at,program_sessions!inner(session_number,status)")
        .eq("group_code", code)
        .eq("question_key", poll.key)
        .eq("program_sessions.session_number", poll.sessionNumber)
        .eq("program_sessions.status", "published")
        .maybeSingle();
      if (error) throw error;
      let group = data ? { status: data.status, closes_at: data.closes_at } : null;

      if (!group) {
        const rehearsal = await database
          .from("session_polls")
          .select("status,closes_at")
          .eq("group_code", code)
          .eq("question_key", poll.key)
          .eq("rehearsal_session_number", poll.sessionNumber)
          .maybeSingle();
        if (rehearsal.error) throw rehearsal.error;
        group = rehearsal.data;
      }

      if (
        !group || group.status !== "open" || !group.closes_at ||
        !(Date.parse(group.closes_at) > Date.now())
      ) {
        return unavailable;
      }
      if (!receipt || !/^[0-9a-f]{64}$/.test(receipt)) {
        cookieJar.set(cookieName, randomBytes(32).toString("hex"), {
          httpOnly: true, secure: process.env.NODE_ENV === "production",
          sameSite: "lax", path: `/poll/${slug}`, maxAge: 4 * 60 * 60,
        });
      }
      return { status: "choose", code };
    }

    if (previous.status !== "choose" || previous.code !== code ||
        typeof option !== "string" || !/^[1-4]$/.test(option) ||
        !receipt || !/^[0-9a-f]{64}$/.test(receipt)) {
      return unavailable;
    }

    const { data, error } = await database.rpc("cast_session_poll_vote", {
      p_session_number: poll.sessionNumber, p_question_key: poll.key, p_code: code,
      p_choice: Number(option),
      p_token_hash: createHash("sha256").update(`${code}:${receipt}`).digest("hex"),
    });
    if (error) throw error;
    if (data === "accepted" || data === "already_voted") {
      return { status: "complete", message: data === "accepted" ? "Thanks. Your vote was counted." : "This browser has already voted." };
    }
    return unavailable;
  } catch {
    return { status: "join", message: "We couldn’t reach the poll. Please try again." };
  }
}
