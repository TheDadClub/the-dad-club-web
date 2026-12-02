import "server-only";

import type Stripe from "stripe";
import { createAdminDatabase } from "./admin";
import { sendSessionTicketConfirmation } from "./sendSessionTicketConfirmation";
import { assertStripeEnvironment, getStripe } from "./stripe";

type TicketCheckoutResult = "confirmed" | "released" | "unpaid" | "review";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function processSessionTicketCheckout(
  event: Stripe.Event,
): Promise<TicketCheckoutResult | null> {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded" &&
    event.type !== "checkout.session.async_payment_failed" &&
    event.type !== "checkout.session.expired"
  ) {
    return null;
  }

  const notification = event.data.object;

  if (notification.metadata?.purchase_kind !== "session_ticket") {
    return null;
  }

  const reservationId = notification.metadata.ticket_reservation_id;

  if (!reservationId || !uuidPattern.test(reservationId) || !notification.id) {
    throw new Error("Invalid ticket checkout reference.");
  }

  assertStripeEnvironment(event.livemode);

  const stripe = getStripe();
  const checkout = await stripe.checkout.sessions.retrieve(notification.id);
  assertStripeEnvironment(checkout.livemode);

  if (
    checkout.mode !== "payment" ||
    checkout.metadata?.purchase_kind !== "session_ticket" ||
    checkout.metadata?.ticket_reservation_id !== reservationId ||
    checkout.client_reference_id !== reservationId
  ) {
    throw new Error("Ticket checkout reference mismatch.");
  }

  const environment = checkout.livemode ? "live" : "sandbox";
  const database = createAdminDatabase();

  const { data: reservation, error: lookupError } = await database
    .from("session_ticket_reservations")
    .select("id,stripe_environment,stripe_price_id,stripe_checkout_session_id")
    .eq("id", reservationId)
    .maybeSingle();

  if (lookupError) {
    throw new Error("Ticket reservation lookup failed.");
  }

  if (!reservation) {
    if (
      event.type === "checkout.session.expired" &&
      checkout.status === "expired" &&
      checkout.payment_status === "unpaid"
    ) {
      // Checkout was created, but no seat was ever assigned to it.
      return "released";
    }

    throw new Error("Ticket checkout does not match a seat hold.");
  }

  if (
    reservation.stripe_environment !== environment ||
    (
      reservation.stripe_checkout_session_id !== null &&
      reservation.stripe_checkout_session_id !== checkout.id
    )
  ) {
    throw new Error("Ticket checkout does not match a seat hold.");
  }

  const settlement = {
    p_reservation_id: reservationId,
    p_stripe_environment: environment,
    p_checkout_session_id: checkout.id,
    p_checkout_expires_at: new Date(checkout.expires_at * 1000).toISOString(),
  };

  if (event.type === "checkout.session.expired") {
    if (checkout.status !== "expired" || checkout.payment_status !== "unpaid") {
      throw new Error("Ticket checkout is not expired and unpaid.");
    }

    const { data, error } = await database.rpc("settle_session_ticket", {
      ...settlement,
      p_action: "release_expired",
    });

    if (error || (data !== "released" && data !== "confirmed")) {
      throw new Error("Expired ticket hold could not be settled.");
    }

    return data === "confirmed" ? "review" : "released";
  }

  if (
    event.type === "checkout.session.async_payment_failed" &&
    checkout.payment_status !== "paid"
  ) {
    const failedPaymentId =
      typeof checkout.payment_intent === "string"
        ? checkout.payment_intent
        : checkout.payment_intent?.id;

    if (
      checkout.status !== "complete" ||
      checkout.payment_status !== "unpaid" ||
      !failedPaymentId
    ) {
      throw new Error("Failed ticket checkout details are incomplete.");
    }

    const payment = await stripe.paymentIntents.retrieve(failedPaymentId);
    assertStripeEnvironment(payment.livemode);

    if (
      payment.metadata.purchase_kind !== "session_ticket" ||
      payment.metadata.ticket_reservation_id !== reservationId ||
      payment.amount !== 5900 ||
      payment.currency !== "aud"
    ) {
      throw new Error("Failed payment does not match the ticket.");
    }

    if (
      payment.status !== "requires_payment_method" &&
      payment.status !== "canceled"
    ) {
      // Keep the seat held if a newer payment attempt may still succeed.
      throw new Error("Ticket payment is not in a failed state.");
    }

    const { data, error } = await database.rpc("settle_session_ticket", {
      ...settlement,
      // This existing action releases a hold after a verified unpaid outcome.
      p_action: "release_expired",
    });

    if (error || (data !== "released" && data !== "confirmed")) {
      throw new Error("Failed ticket payment could not be settled.");
    }

    return data === "confirmed" ? "review" : "released";
  }

  if (checkout.payment_status !== "paid") {
    return "unpaid";
  }

  const paymentIntentId =
    typeof checkout.payment_intent === "string"
      ? checkout.payment_intent
      : checkout.payment_intent?.id;

  const email = checkout.customer_details?.email?.trim();

  if (
    checkout.status !== "complete" ||
    checkout.amount_total !== 5900 ||
    checkout.currency !== "aud" ||
    !paymentIntentId ||
    !email
  ) {
    throw new Error("Paid ticket checkout details are incomplete.");
  }

  const [items, payment] = await Promise.all([
    stripe.checkout.sessions.listLineItems(checkout.id, { limit: 2 }),
    stripe.paymentIntents.retrieve(paymentIntentId),
  ]);

  assertStripeEnvironment(payment.livemode);

  if (
    items.has_more ||
    items.data.length !== 1 ||
    items.data[0].quantity !== 1 ||
    items.data[0].price?.id !== reservation.stripe_price_id ||
    payment.status !== "succeeded" ||
    payment.amount_received !== 5900 ||
    payment.currency !== "aud" ||
    payment.metadata.purchase_kind !== "session_ticket" ||
    payment.metadata.ticket_reservation_id !== reservationId
  ) {
    throw new Error("Ticket payment verification failed.");
  }

  const { data, error } = await database.rpc("settle_session_ticket", {
    ...settlement,
    p_action: "confirm_paid",
    p_payment_intent_id: paymentIntentId,
    p_purchaser_email: email,
  });

  if (error || (data !== "confirmed" && data !== "review")) {
    throw new Error("Paid ticket could not be settled.");
  }

  if (data === "confirmed") {
    const emailOutcome = await sendSessionTicketConfirmation(reservationId);

    if (emailOutcome === "not_confirmed") {
      console.error(
        "Session ticket confirmation email requires review:",
        reservationId,
      );
    }
  }

  return data;
}
