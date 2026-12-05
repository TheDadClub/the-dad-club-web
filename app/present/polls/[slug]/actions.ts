"use server";

import { createAdminDatabase } from "../../../../lib/admin";
import { createAuthClient } from "../../../../lib/supabase/server";
import { validPollPresenterToken } from "../../../../lib/pollPresenter";
import { getSessionPoll } from "../../../../lib/sessionPolls";

export async function showPollResults(slug: string, room: number, token: string) {
  const question = getSessionPoll(slug);
  if (process.env.SESSION_POLLS_ENABLED !== "true" || !question ||
    ![1, 2, 3].includes(room) || !validPollPresenterToken(question.slug, room, token)) {
    return { status: "invalid" } as const;
  }

  const auth = await createAuthClient();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return { status: "signin" } as const;
  const database = createAdminDatabase();
  const { data: admin, error: accessError } = await database.from("admin_users")
    .select("user_id").eq("user_id",user.id).maybeSingle();
  if(accessError) return { status: "error" } as const;
  const { data, error } = admin
    ? await database.rpc("close_and_reveal_session_poll_room", {
      p_session_number: question.sessionNumber, p_question_key: question.key, p_room: room,
    })
    : await database.rpc("facilitator_close_poll", {
      p_user:user.id, p_number:question.sessionNumber, p_key:question.key, p_room:room,
    });
  if (error) return { status: "error" } as const;
  if (data?.status !== "revealed") return { status: "unavailable" } as const;
  const counts: number[] | null = Array.isArray(data.counts)
    ? question.options.map((_, index) => Number(data.counts[index] ?? 0))
    : null;
  return { status: "revealed", question: question.question, options: question.options, counts } as const;
}
