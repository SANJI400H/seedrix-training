import "server-only";
import { paymentProvider, type PaymentMethod } from "./provider";

const isTrue = (v: string | undefined) => (v ?? "").trim().toLowerCase() === "true";

/**
 * Online methods a client may choose now. Empty when no provider is configured.
 * Each method needs its own approval from the provider, so card, Tabby and Tamara all
 * stay hidden until their own switch is set to true.
 */
export function enabledMethods(): PaymentMethod[] {
  if (!paymentProvider()) return [];
  const out: PaymentMethod[] = [];
  if (isTrue(process.env.PAYMENT_CARD_ENABLED)) out.push("card");
  if (isTrue(process.env.PAYMENT_TABBY_ENABLED)) out.push("tabby");
  if (isTrue(process.env.PAYMENT_TAMARA_ENABLED)) out.push("tamara");
  return out;
}
