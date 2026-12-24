import "server-only";
import { paymentProvider, type PaymentMethod } from "./provider";

const isTrue = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "true";
const isFalse = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "false";

/**
 * Online methods a client may choose now. Empty when no provider is configured.
 * Card is on unless switched off. Tabby and Tamara need their own approval, so each
 * stays hidden until its switch is set to true.
 */
export function enabledMethods(): PaymentMethod[] {
  if (!paymentProvider()) return [];
  const out: PaymentMethod[] = [];
  if (!isFalse(process.env.PAYMENT_CARD_ENABLED)) out.push("card");
  if (isTrue(process.env.PAYMENT_TABBY_ENABLED)) out.push("tabby");
  if (isTrue(process.env.PAYMENT_TAMARA_ENABLED)) out.push("tamara");
  return out;
}
