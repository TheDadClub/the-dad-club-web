export const capPreorderDispatch =
  "We’ll ship your cap as soon as it’s back in stock. We expect stock in 2–3 weeks; delivery takes additional time.";

export const capInStockDispatch =
  "We dispatch within two business days of purchase after successful payment and receipt of complete delivery details. Delivery takes additional time.";

export function isCapPreorder() {
  return process.env.CAP_IN_STOCK !== "true";
}
