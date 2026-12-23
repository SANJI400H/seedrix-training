import { NextResponse } from "next/server";
import { z } from "zod";
import { enabledMethods } from "@/lib/payments/methods";
import { getPaymentGateway, paymentProvider, PaymentsUnavailableError } from "@/lib/payments/provider";
import { amountDue } from "@/lib/payments/settle-plan";
import { invoicePageUrl, publicOrigin } from "@/lib/site-url";
import { getSupabaseAdmin } from "@/lib/supabase";

const schema = z.object({
  invoiceId: z.string().uuid(),
  method: z.enum(["card", "tabby", "tamara"]),
  locale: z.enum(["en", "ar"]),
});

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", parsed.data.invoiceId)
    .single();

  if (error || !invoice) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  if (invoice.status === "cancelled" || invoice.status === "draft") {
    return NextResponse.json({ error: "not_payable" }, { status: 409 });
  }
  // charge what is still owed, not the original total (bills can be part-paid)
  const due = amountDue(invoice);
  if (due <= 0) {
    return NextResponse.json({ error: "already_paid" }, { status: 409 });
  }

  let gateway;
  try {
    gateway = getPaymentGateway();
  } catch (err) {
    if (err instanceof PaymentsUnavailableError) {
      return NextResponse.json({ error: "payments_unavailable" }, { status: 503 });
    }
    throw err;
  }

  if (!enabledMethods().includes(parsed.data.method)) {
    return NextResponse.json({ error: "method_unavailable" }, { status: 409 });
  }

  const origin = publicOrigin(request);
  let session;
  try {
    session = await gateway.createCheckout({
      amountAed: due,
      invoiceNumber: invoice.invoice_number,
      invoiceId: invoice.id,
      method: parsed.data.method,
      customerEmail: invoice.client_email ?? "payments@seedrixlearning.ae",
      customerName: invoice.client_name,
      successUrl: invoicePageUrl(origin, parsed.data.locale, invoice.id, true),
      cancelUrl: invoicePageUrl(origin, parsed.data.locale, invoice.id),
    });
  } catch (err) {
    console.error(`[payments] could not start ${parsed.data.method} for ${invoice.invoice_number}:`, (err as Error).message);
    return NextResponse.json({ error: "provider_error" }, { status: 502 });
  }

  await supabase.from("payments").insert({
    invoice_id: invoice.id,
    provider: paymentProvider(),
    provider_ref: session.providerRef,
    method: parsed.data.method,
    amount_aed: due,
    status: "pending",
  });

  return NextResponse.json({ redirectUrl: session.redirectUrl });
}
