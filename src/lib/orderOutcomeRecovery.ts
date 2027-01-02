/** V88 R3: resposta incerta exige consulta, nunca uma nova tentativa por canal paralelo. */
const EXPLICIT_REJECTIONS = new Set([
  "SERVICE_CONFIG", "AUTH_REQUIRED", "PAYLOAD_INVALID", "CART_INVALID",
  "PRODUCT_UNAVAILABLE", "PRICE_CHANGED", "DELIVERY_CHANGED", "PHONE_INVALID",
  "ADDRESS_INVALID", "PAYMENT_INVALID", "PAYMENT_DISABLED", "PAYMENT_CHANGE_INVALID", "PAYMENT_CHANGE_SHORT", "IDEMPOTENCY_REQUIRED",
  "SCHEDULE_REQUIRED", "SCHEDULE_INVALID", "STORE_MAINTENANCE", "STORE_PICKUP_ONLY",
]);
/** Não afirma que o pedido foi criado: apenas orienta o cliente a conferir. */
export function orderOutcomeNeedsReview(code: string): boolean {
  const normalized = String(code || "").trim().toUpperCase();
  if (EXPLICIT_REJECTIONS.has(normalized) || /^(COUPON_|REWARD_|ADDON_|UPSELL_|SCHEDULE_)/.test(normalized)) return false;
  return true; // timeout, rede, erro inesperado e servidor sobrecarregado são ambíguos
}
