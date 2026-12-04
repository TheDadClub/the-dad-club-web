import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

function signature(slug: string, room: number) {
  const secret = process.env.POLL_PRESENTER_SECRET || process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Poll presenter configuration is missing.");
  return createHmac("sha256", secret).update(`dad-club:poll-presenter:v2:${slug}:${room}`).digest("hex");
}

export function pollPresenterLink(slug: string, room: number) {
  const query = room === 1 ? "" : `?room=${room}`;
  return `https://thedadclub.com.au/present/polls/${slug}${query}#${signature(slug, room)}`;
}

export function validPollPresenterToken(slug: string, room: number, token: string) {
  return /^[0-9a-f]{64}$/.test(token) &&
    timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(signature(slug, room), "hex"));
}
