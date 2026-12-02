"use client";

import { useSearchParams } from "next/navigation";

const messages = new Map([
  ["submitted", "We’re checking your payment. Your seat is confirmed once you receive your booking confirmation. Please don’t pay again while you’re waiting."],
  ["cancelled", "You left checkout. An unpaid hold will be released when checkout expires."],
  ["full", "That session has filled up. Check the other dates or sign up for session updates."],
  ["changed", "The session details changed. Review the updated date, time and venue before trying again."],
  ["verification", "We couldn’t verify the booking request. Please complete the verification check and try again."],
  ["terms", "Please review and confirm the ticket details before continuing."],
  ["invalid", "We couldn’t read the booking details. Please try again from the session listing."],
  ["unavailable", "We couldn’t start checkout. Please try again shortly."],
]);

export default function SessionTicketNotice() {
  const status = useSearchParams().get("ticket_status");
  const message = status ? messages.get(status) : undefined;

  if (!message) return null;

  return (
    <p role="status" className="mt-4 rounded-xl bg-[#FBF8F0] p-4 text-sm leading-relaxed text-[#173A2C]">
      {message}
    </p>
  );
}
