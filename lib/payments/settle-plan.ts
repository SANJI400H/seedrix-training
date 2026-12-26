/**
 * Decides what a confirmed online payment does to an invoice. Pure, so it is unit-tested.
 *
 * - Staff-portal bills (kind = "bill") get a real ledger entry (client_payments), so the
 *   teacher / commission / academy split, balances, reports and the bill's paid/partial
 *   status all come from the database exactly as for a payment recorded by staff.
 * - Website invoices (self-serve packs and quoted invoices, kind = null) reach the same
 *   ledger once the full total has arrived: settle_website_invoice() (migration 008) finds or
 *   creates the client, student and course, and links the invoice to them.
 */

export type SettleInvoice = {
  status: string;
  kind: string | null;
  student_id: string | null;
  total_aed: number | string;
  amount_paid?: number | string | null;
};

export type SettlePlan =
  | { action: "ledger"; amount: number; overpaid: boolean }
  | { action: "website"; amount: number }
  | { action: "already_paid" }
  | { action: "reject"; reason: string };

const cents = (n: number) => Math.round(n * 100);

/** What is still owed on an invoice, in AED. */
export function amountDue(inv: SettleInvoice): number {
  if (inv.status === "cancelled" || inv.kind === "receipt") return 0;
  const total = Number(inv.total_aed);
  const paid = inv.kind ? Number(inv.amount_paid ?? 0) : inv.status === "paid" ? total : 0;
  return Math.max(0, (cents(total) - cents(paid)) / 100);
}

export type InvoicePageState = "pay" | "confirming" | "paid" | "cancelled" | "closed";

/**
 * What the client's invoice page shows. Coming back from the payment page proves nothing:
 * the invoice counts as paid only when the webhook has recorded the money.
 */
export function invoicePageState(inv: SettleInvoice, returned: boolean): InvoicePageState {
  if (inv.status === "cancelled") return "cancelled";
  if (inv.status === "paid") return "paid";
  if (inv.status === "draft" || amountDue(inv) <= 0) return "closed";
  return returned ? "confirming" : "pay";
}

export function planSettlement(inv: SettleInvoice, capturedAed: number | null): SettlePlan {
  if (inv.status === "cancelled") return { action: "reject", reason: "invoice is cancelled" };
  if (inv.kind === "receipt") return { action: "reject", reason: "receipts cannot be paid online" };

  if (inv.kind === "bill") {
    if (!inv.student_id) return { action: "reject", reason: "bill has no student" };
    if (capturedAed == null || !(capturedAed > 0)) {
      return { action: "reject", reason: "no captured amount" };
    }
    return {
      action: "ledger",
      amount: cents(capturedAed) / 100,
      overpaid: cents(capturedAed) > cents(amountDue(inv)),
    };
  }

  if (inv.status === "paid") return { action: "already_paid" };
  const total = Number(inv.total_aed);
  const amount = capturedAed ?? total;
  if (cents(amount) < cents(total)) {
    return { action: "reject", reason: `captured ${amount} is less than the total ${total}` };
  }
  return { action: "website", amount };
}
