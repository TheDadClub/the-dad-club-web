import "server-only";

import { createAdminDatabase } from "./admin";
import { displaySessionDate, sessionTitle } from "./programSessions";

type ConfirmationDetails = {
  email: string;
  session_number: number;
  starts_at: string;
  ends_at: string;
  venue_name: string;
  venue_address: string;
  stripe_environment: "live" | "sandbox";
};

type EmailOutcome = "accepted" | "skipped" | "not_confirmed";

export async function sendSessionTicketConfirmation(
  reservationId: string,
): Promise<EmailOutcome> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) return "not_confirmed";

  try {
    const database = createAdminDatabase();
    const { data, error } = await database.rpc(
      "claim_session_ticket_confirmation",
      { p_reservation_id: reservationId },
    );

    if (error) return "not_confirmed";
    if (!data) return "skipped";

    const details = data as ConfirmationDetails;
    const email = details.email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "not_confirmed";
    }

    const title = sessionTitle(details.session_number);
    const sandbox = details.stripe_environment === "sandbox";

    const text = [
      ...(sandbox ? ["Sandbox booking — no real payment was taken.", ""] : []),
      "You're booked in.",
      "",
      "One seat is confirmed for your in-person Dad Club session.",
      "",
      `Session: ${title}`,
      `Starts: ${displaySessionDate(details.starts_at)} (Adelaide time)`,
      `Ends: ${displaySessionDate(details.ends_at)} (Adelaide time)`,
      `Venue: ${details.venue_name}`,
      `Address: ${details.venue_address}`,
      `Booking reference: ${reservationId}`,
      "",
      "Food and drinks are available to buy separately at the venue.",
      "Need to ask a question or change your booking? Reply to this email.",
      "",
      "The Dad Club",
    ].join("\n");

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `session-ticket-confirmation/${reservationId}`,
      },
      body: JSON.stringify({
        from,
        to: [email],
        reply_to: "hello@thedadclub.com.au",
        subject: `${sandbox ? "[Sandbox] " : ""}The Dad Club — Booking confirmed: ${title}`,
        text,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) return "not_confirmed";

    const result: { id?: unknown } = await response.json();
    if (typeof result.id !== "string" || !result.id) {
      return "not_confirmed";
    }

    const { data: recorded, error: recordError } = await database.rpc(
      "accept_session_ticket_confirmation",
      {
        p_reservation_id: reservationId,
        p_provider_email_id: result.id,
      },
    );

    return !recordError && recorded === true ? "accepted" : "not_confirmed";
  } catch {
    return "not_confirmed";
  }
}
