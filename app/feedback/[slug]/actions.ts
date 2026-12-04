"use server";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createAdminDatabase } from "../../../lib/admin";
import { getSessionPoll, pollIdPattern } from "../../../lib/sessionPolls";

export async function submitFeedback(slug: string, delivery: string, _previous: string, form: FormData) {
  const session = getSessionPoll(slug);
  const rating = form.get("rating");
  if (!session || !pollIdPattern.test(delivery) || typeof rating !== "string" || !/^[1-5]$/.test(rating)) return "invalid";
  const jar = await cookies();
  const key = `dc_feedback_${delivery}`;
  let receipt = jar.get(key)?.value;
  if (!receipt || !/^[0-9a-f]{64}$/.test(receipt)) {
    receipt = randomBytes(32).toString("hex");
    jar.set(key, receipt, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/feedback", maxAge: 86400 });
  }
  const { data, error } = await createAdminDatabase().rpc("submit_session_qr_feedback", {
    p_session_number: session.sessionNumber, p_session_id: delivery,
    p_receipt_hash: createHash("sha256").update(`${delivery}:${receipt}`).digest("hex"), p_rating: Number(rating),
  });
  return error ? "error" : String(data);
}
