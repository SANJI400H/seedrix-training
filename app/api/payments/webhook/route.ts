import { NextResponse } from "next/server";
import { notifyPaymentProblem, notifyRecruitPaid, sendPaymentConfirmation } from "@/lib/email";
import { buildInvoicePdf } from "@/lib/invoice-pdf";
import {
  getPaymentGateway,
  paymentProvider,
  PaymentsUnavailableError,
} from "@/lib/payments/provider";
import { amountDue, planSettlement } from "@/lib/payments/settle-plan";
import { invoicePageUrl, publicOrigin } from "@/lib/site-url";
import { getSupabaseAdmin } from "@/lib/supabase";

/** Today's date in the UAE, for the ledger's paid_on. */
function dubaiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date());
}

async function markPaid(opts: {
  invoiceId: string;
  providerRef: string;
  method: string;
  amountAed: number | null;
}) {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("Supabase not configured");

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", opts.invoiceId)
    .maybeSingle();
  if (error || !invoice) return { invoice: null, settled: false };

  const plan = planSettlement(invoice, opts.amountAed);
  const provider = paymentProvider() ?? "unknown";
  const ref = opts.providerRef || `invoice-${invoice.id}`;

  if (plan.action === "reject") {
    console.error(`[payments] not settled: invoice ${invoice.invoice_number} (${ref}): ${plan.reason}`);
    // money may have arrived that no invoice can take (e.g. cancelled while the client was
    // paying): keep a record and tell the team once, however often the webhook comes
    const { data: seen } = await supabase
      .from("payments")
      .select("id")
      .eq("invoice_id", invoice.id)
      .eq("provider_ref", ref)
      .eq("status", "failed")
      .limit(1);
    if (!seen?.length) {
      await supabase.from("payments").insert({
        invoice_id: invoice.id,
        provider,
        provider_ref: ref,
        method: opts.method,
        amount_aed: opts.amountAed ?? 0,
        status: "failed",
        raw: { not_settled: plan.reason },
      });
      await notifyPaymentProblem({
        invoiceNumber: invoice.invoice_number,
        amountAed: opts.amountAed,
        reference: ref,
        reason: plan.reason,
      });
    }
    return { invoice, settled: false };
  }
  if (plan.action === "already_paid") return { invoice, settled: false };

  if (plan.action === "ledger") {
    // One ledger entry per provider order: a webhook delivered twice is a no-op
    // (also enforced by a unique index on bank_ref, see migration 004).
    const bankRef = `online:${ref}`;
    const { data: existing } = await supabase
      .from("client_payments")
      .select("id")
      .eq("bank_ref", bankRef)
      .maybeSingle();
    if (existing) return { invoice, settled: false };

    const { data: student } = await supabase
      .from("students")
      .select("rep_id")
      .eq("id", invoice.student_id)
      .maybeSingle();

    const { error: insErr } = await supabase.from("client_payments").insert({
      paid_on: dubaiToday(),
      student_id: invoice.student_id,
      amount: plan.amount,
      method: "card",
      payer_name: invoice.client_name,
      bank_ref: bankRef,
      rep_id: student?.rep_id ?? null,
      // commission stays at 0 until an owner or admin enters the share (migration 005)
      teacher_share: 0,
      teacher_share_pending: true,
      invoice_id: invoice.id,
      overpay_confirmed: plan.overpaid,
      note:
        `Paid online (${provider}, ${opts.method}) for invoice ${invoice.invoice_number}. ` +
        `Teacher share needed.` +
        (plan.overpaid ? " More than the amount due was paid." : ""),
    });
    if (insErr) {
      if (insErr.code === "23505") return { invoice, settled: false }; // concurrent duplicate
      throw new Error(`Ledger entry failed: ${insErr.message}`);
    }
  } else {
    const { data: paymentId, error: settleErr } = await supabase.rpc("settle_website_invoice", {
      p_invoice: invoice.id,
      p_amount: plan.amount,
      p_method: "card",
      p_ref: `online:${ref}`,
      p_note: `Paid online (${provider}, ${opts.method}) for invoice ${invoice.invoice_number}.`,
    });
    if (settleErr) {
      if (settleErr.code === "23505") return { invoice, settled: false }; // concurrent duplicate
      throw new Error(`Ledger entry failed: ${settleErr.message}`);
    }
    if (!paymentId) return { invoice, settled: false }; // another delivery won the race
  }

  await supabase.from("payments").insert({
    invoice_id: invoice.id,
    provider,
    provider_ref: ref,
    method: opts.method,
    amount_aed: plan.amount,
    status: "paid",
  });

  const { data: fresh } = await supabase.from("invoices").select("*").eq("id", invoice.id).single();
  const current = fresh ?? invoice;
  if (current.status === "paid") {
    const pdf = await buildInvoicePdf({ ...current, status: "paid" });
    if (current.client_email) {
      await sendPaymentConfirmation({
        to: current.client_email,
        locale: current.locale === "ar" ? "ar" : "en",
        invoiceNumber: current.invoice_number,
        totalAed: String(current.total_aed),
        pdf,
      });
    }
  }
  await notifyRecruitPaid({
    recruitEmail: current.recruit_email,
    invoiceNumber: current.invoice_number,
    clientName: current.client_name,
  });

  return { invoice: current, settled: true };
}

export async function POST(request: Request) {
  const raw = await request.text();
  let event;
  try {
    event = await getPaymentGateway().parseWebhook(raw, request.headers);
  } catch (err) {
    if (err instanceof PaymentsUnavailableError) {
      return NextResponse.json({ error: "payments_unavailable" }, { status: 503 });
    }
    const status = (err as { status?: number }).status;
    console.error("[payments] webhook rejected:", (err as Error).message);
    return NextResponse.json({ error: "rejected" }, { status: status ?? 400 });
  }
  if (event.status !== "paid" || !event.invoiceId) {
    return NextResponse.json({ ok: true, ignored: true });
  }
  await markPaid({
    invoiceId: event.invoiceId,
    providerRef: event.providerRef,
    method: event.method,
    amountAed: event.amountAed,
  });
  return NextResponse.json({ ok: true });
}

/**
 * Test-mode return URL: finalizes the payment without taking money, so it only
 * works when the active provider is "mock", which production refuses by default.
 */
export async function GET(request: Request) {
  if (paymentProvider() !== "mock") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const url = new URL(request.url);
  const invoiceId = url.searchParams.get("invoice");
  const ref = url.searchParams.get("ref") ?? "mock";
  const method = url.searchParams.get("method") ?? "card";
  if (!invoiceId || !/^[0-9a-f-]{36}$/i.test(invoiceId)) {
    return NextResponse.json({ error: "missing" }, { status: 400 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const { data: inv } = await supabase.from("invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (!inv) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { invoice } = await markPaid({
    invoiceId,
    providerRef: ref,
    method,
    amountAed: amountDue(inv) || null,
  });
  const locale = invoice?.locale === "ar" ? "ar" : "en";
  return NextResponse.redirect(invoicePageUrl(publicOrigin(request), locale, invoiceId, true));
}
