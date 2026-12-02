import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminDatabase } from "../../../../lib/admin";
import { sessionInformation } from "../../../../lib/sessionInformation";
import { assertStripeEnvironment, getStripe, getStripeEnvironment } from "../../../../lib/stripe";

export const maxDuration = 120;

const liveOrigin = "https://www.thedadclub.com.au";
const maximumBodyBytes = 16_384;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const responseHeaders = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

function reply(message: string, status: number) {
  return new NextResponse(message, { status, headers: responseHeaders });
}

function ticketReturnUrl(status: string, sessionSlug?: string) {
  const url = new URL(sessionSlug ? `/sessions/${sessionSlug}` : "/", liveOrigin);
  url.searchParams.set("ticket_status", status);
  url.hash = "upcoming-dates";
  return url;
}

function returnToProgram(status: string) {
  return NextResponse.redirect(ticketReturnUrl(status), {
    status: 303,
    headers: responseHeaders,
  });
}

async function readForm(request: NextRequest) {
  const contentType = request.headers.get("content-type")
    ?.split(";")[0].trim().toLowerCase();

  if (contentType !== "application/x-www-form-urlencoded" || !request.body) {
    throw new Error("Invalid form.");
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumBodyBytes) {
        await reader.cancel();
        throw new Error("Form too large.");
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  return new URLSearchParams(body);
}

async function verifyTurnstile(token: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !token || token.length > 2048) return false;

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({ secret, response: token }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (!response.ok) return false;

    const result: { success?: boolean; action?: string; hostname?: string } =
      await response.json();

    return result.success === true &&
      result.action === "purchase_checkout" &&
      result.hostname === new URL(liveOrigin).hostname;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  if (process.env.SESSION_TICKET_CHECKOUT_ENABLED !== "true") {
    return reply("Ticket checkout is unavailable.", 404);
  }

  if (
    request.nextUrl.origin !== liveOrigin ||
    request.headers.get("origin") !== liveOrigin
  ) {
    return reply("Forbidden.", 403);
  }

  let form: URLSearchParams;

  try {
    form = await readForm(request);
  } catch {
    return returnToProgram("invalid");
  }

  const requestedSlug = form.get("session_slug");
  const sessionSlug = sessionInformation.find(
    (session) => session.slug === requestedSlug,
  )?.slug;

  function returnToProgram(status: string) {
    return NextResponse.redirect(ticketReturnUrl(status, sessionSlug), {
      status: 303,
      headers: responseHeaders,
    });
  }

  const fields = new Set([
    "session_id",
    "session_slug",
    "reviewed_session",
    "terms_version",
    "terms_accepted",
    "cf-turnstile-response",
  ]);
  for (const key of form.keys()) {
    if (!fields.has(key) || form.getAll(key).length !== 1) {
      return returnToProgram("invalid");
    }
  }

  const sessionId = form.get("session_id") ?? "";
  if (!uuidPattern.test(sessionId)) return returnToProgram("invalid");

  if (sessionId !== process.env.SESSION_TICKET_LIVE_SESSION_ID?.trim()) {
    return returnToProgram("unavailable");
  }

  const termsVersion = form.get("terms_version");
  if (
    termsVersion !== "session-ticket-v1" ||
    form.get("terms_accepted") !== "yes"
  ) {
    return returnToProgram("terms");
  }

  let reviewedSession: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(form.get("reviewed_session") ?? "");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return returnToProgram("invalid");
    }
    reviewedSession = parsed as Record<string, unknown>;
  } catch {
    return returnToProgram("invalid");
  }

  const { session_number, starts_at, ends_at, venue_name, venue_address } =
    reviewedSession;
  if (
    typeof session_number !== "number" ||
    !Number.isInteger(session_number) ||
    session_number < 1 || session_number > 5 ||
    typeof starts_at !== "string" || starts_at.length > 40 ||
    !Number.isFinite(Date.parse(starts_at)) ||
    typeof ends_at !== "string" || ends_at.length > 40 ||
    !Number.isFinite(Date.parse(ends_at)) ||
    typeof venue_name !== "string" || !venue_name || venue_name.length > 150 ||
    typeof venue_address !== "string" || !venue_address || venue_address.length > 300
  ) {
    return returnToProgram("invalid");
  }

  if (!(await verifyTurnstile(form.get("cf-turnstile-response") ?? ""))) {
    return returnToProgram("verification");
  }

  const priceId = process.env.STRIPE_PRICE_SESSION_TICKET?.trim();
  const paymentConfig = process.env.STRIPE_SESSION_TICKET_PAYMENT_CONFIG?.trim();

  if (
    !priceId || !/^price_[A-Za-z0-9]+$/.test(priceId) ||
    !paymentConfig || !/^pmc_[A-Za-z0-9]+$/.test(paymentConfig)
  ) {
    return returnToProgram("unavailable");
  }

  const reservationId = randomUUID();
  let stripe: ReturnType<typeof getStripe> | undefined;
  let checkoutId: string | undefined;

  try {
    if (getStripeEnvironment() !== "live") {
      return returnToProgram("unavailable");
    }

    stripe = getStripe();
    const price = await stripe.prices.retrieve(priceId);
    assertStripeEnvironment(price.livemode);

    if (
      !price.active || price.type !== "one_time" ||
      price.currency !== "aud" || price.unit_amount !== 5900
    ) {
      return returnToProgram("unavailable");
    }

    const metadata = {
      purchase_kind: "session_ticket",
      ticket_reservation_id: reservationId,
    };

    const checkout = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        line_items: [{ price: priceId, quantity: 1 }],
        client_reference_id: reservationId,
        metadata,
        payment_intent_data: { metadata },
        payment_method_configuration: paymentConfig,
        expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
        success_url: ticketReturnUrl("submitted", sessionSlug).toString(),
        cancel_url: ticketReturnUrl("cancelled", sessionSlug).toString(),
      },
      { idempotencyKey: `session-ticket/${reservationId}` },
    );

    assertStripeEnvironment(checkout.livemode);
    checkoutId = checkout.id;

    const url = checkout.url ? new URL(checkout.url) : null;
    const methods: unknown = Reflect.get(checkout, "payment_method_types");

    if (
      !url || url.origin !== "https://checkout.stripe.com" ||
      checkout.status !== "open" || !Array.isArray(methods) ||
      !methods.includes("card") ||
      methods.some((method) => method !== "card" && method !== "link")
    ) {
      throw new Error("Expected an open Checkout Session with Cards and optional Link.");
    }

    const { data, error } = await createAdminDatabase().rpc(
      "link_reviewed_session_ticket_hold",
      {
        p_reservation_id: reservationId,
        p_session_id: sessionId,
        p_stripe_environment: "live",
        p_stripe_price_id: price.id,
        p_checkout_session_id: checkout.id,
        p_checkout_expires_at: new Date(checkout.expires_at * 1000).toISOString(),
        p_reviewed_session: {
          session_number, starts_at, ends_at, venue_name, venue_address,
        },
        p_terms_version: termsVersion,
      },
    );

    if (
      error?.message === "This session is full." ||
      error?.message === "Session details changed."
    ) {
      await stripe.checkout.sessions.expire(checkout.id).catch(() => {});
      return returnToProgram(
        error.message === "This session is full." ? "full" : "changed",
      );
    }

    if (error || data !== reservationId) {
      throw new Error("Could not link checkout to the seat hold.");
    }

    return NextResponse.redirect(url, { status: 303, headers: responseHeaders });
  } catch {
    if (stripe && checkoutId) {
      await stripe.checkout.sessions.expire(checkoutId).catch(() => {});
    }
    console.error("Session ticket checkout could not be started:", reservationId);
    return returnToProgram("unavailable");
  }
}
