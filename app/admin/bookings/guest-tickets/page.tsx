import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "../../../../lib/admin";
import { displaySessionDate, sessionTitle } from "../../../../lib/programSessions";

type GuestTicket = {
  reservation_id: string;
  session_number: number;
  starts_at: string;
  venue_name: string;
  ticket_status: "held" | "confirmed" | "released" | "refunded";
  purchaser_email: string | null;
  stripe_environment: "live" | "sandbox";
  checkout_expires_at: string | null;
  email_status: "accepted" | "review" | "pending" | "not queued";
};

const emailLabels: Record<GuestTicket["email_status"], string> = {
  accepted: "Accepted by Resend",
  review: "Send outcome needs checking",
  pending: "Pending",
  "not queued": "Not queued",
};

async function GuestTickets() {
  const { database } = await requireAdmin();
  const { data, error } = await database.rpc("list_admin_guest_session_tickets");

  if (error) {
    console.error("Guest ticket lookup failed:", error.code);
    return <p role="alert">Guest tickets couldn’t be loaded.</p>;
  }

  const tickets = (data ?? []) as GuestTicket[];

  if (tickets.length === 0) return <p>No guest tickets yet.</p>;

  return (
    <ul className="space-y-3">
      {tickets.map((ticket) => (
        <li
          key={ticket.reservation_id}
          className="rounded-2xl border border-[#173A2C]/15 bg-[#FBF8F0] p-4"
        >
          <h2 className="font-extrabold">
            {sessionTitle(ticket.session_number)} · {ticket.ticket_status}
            {ticket.stripe_environment === "sandbox" ? " · Sandbox" : ""}
          </h2>
          <p className="mt-1 text-sm">
            {displaySessionDate(ticket.starts_at)} · {ticket.venue_name}
          </p>
          {ticket.purchaser_email && (
            <p className="mt-1 break-all text-sm">{ticket.purchaser_email}</p>
          )}
          {ticket.ticket_status === "held" && ticket.checkout_expires_at && (
            <p className="mt-1 text-sm">
              Checkout expiry: {displaySessionDate(ticket.checkout_expires_at)}
            </p>
          )}
          {ticket.ticket_status === "confirmed" && (
            <p className="mt-1 text-sm">
              Confirmation email: {emailLabels[ticket.email_status]}
            </p>
          )}
          <p className="mt-2 break-all text-xs">
            Reference: {ticket.reservation_id}
          </p>
        </li>
      ))}
    </ul>
  );
}

export default function GuestTicketsPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-10 text-[#173A2C]">
      <Link href="/admin/bookings" className="text-sm font-bold underline">
        ← Back to bookings
      </Link>
      <h1 className="mt-4 text-3xl font-black">Guest session tickets</h1>
      <p className="mb-6 mt-2 text-sm">
        The most recent 100 single-session ticket reservations. Times are
        shown in Adelaide time.
      </p>
      <Suspense fallback={<p>Loading guest tickets…</p>}>
        <GuestTickets />
      </Suspense>
    </main>
  );
}
