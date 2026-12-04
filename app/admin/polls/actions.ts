"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin";
import { getSessionPoll, pollIdPattern } from "../../../lib/sessionPolls";

export async function manageSessionPoll(form: FormData) {
  const { database } = await requireAdmin();
  if (process.env.SESSION_POLLS_ENABLED !== "true") redirect("/admin/polls");
  const slug = form.get("session");
  const selected = typeof slug === "string" ? getSessionPoll(slug) : undefined;
  if (!selected) redirect("/admin/polls");
  const destination = `/admin/polls?session=${selected.slug}`;
  const id = form.get("id");
  const action = form.get("operation");
  let ok = false;

  if (typeof id === "string" && pollIdPattern.test(id)) {
    if (action === "schedule" || action === "open" || action === "close" || action === "reveal") {
      const { data, error } = await database.from("session_polls")
        .select("id").eq("id", id).eq("question_key", selected.key)
        .not("session_id", "is", null).maybeSingle();
      if (error || !data) redirect(`${destination}&status=retry`);
    }
    if (action === "create") {
      const { data, error } = await database.from("program_sessions")
        .select("id").eq("id", id).eq("session_number", selected.sessionNumber)
        .eq("status", "published").maybeSingle();
      if (!error && data) {
        const result = await database.from("session_polls").insert({
          session_id: id, question_key: selected.key,
          group_code: randomBytes(5).toString("hex"),
        });
        ok = !result.error;
      }
    } else if (action === "schedule") {
      const room = form.get("room");
      if (room === "1" || room === "2" || room === "3") {
        const result = await database.from("session_polls")
          .update({ scheduled_room: Number(room) }).eq("id", id)
          .eq("status", "draft").select("id").maybeSingle();
        ok = !result.error && !!result.data;
      }
    } else if (action === "open") {
      const room = form.get("room");
      if (room === "1" || room === "2" || room === "3") {
        const result = await database.rpc("open_session_poll_room", { p_id: id, p_room: Number(room) });
        if (!result.error && result.data === "occupied") redirect(`${destination}&status=occupied`);
        ok = !result.error && result.data === "opened";
      }
    } else if (action === "close" || action === "reveal") {
      const result = await database.rpc("control_session_poll", { p_id: id, p_action: action });
      ok = !result.error && result.data === true;
    }
  }

  redirect(`${destination}&status=${ok ? "updated" : "retry"}`);
}
