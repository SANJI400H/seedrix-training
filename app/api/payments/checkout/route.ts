import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { checkoutSchema } from "@/lib/validation";
import { PACKAGES, publishedPriceToInvoice } from "@/lib/packages";
import { getSupabaseAdmin } from "@/lib/supabase";
import { invoicePageUrl, publicOrigin } from "@/lib/site-url";
import { loadSettings } from "@/lib/portal/data";
import { enabledMethods } from "@/lib/payments/methods";
import { getPaymentGateway, paymentProvider, PaymentsUnavailableError } from "@/lib/payments/provider";

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  // check payments are configured before an invoice number is used up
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

  const pkg = PACKAGES[parsed.data.packageCode];
  const settings = await loadSettings(supabase);
  const vatRate = settings.vat_enabled && settings.trn ? settings.vat_rate : 0;
  const money = publishedPriceToInvoice(pkg.priceAed, vatRate);
  const tc = await getTranslations({ locale: parsed.data.locale, namespace: "catalog" });
  const description = `${tc(`${pkg.code}.name`)}: ${tc(`${pkg.code}.details`)}`;

  const { data: numberRow, error: numErr } = await supabase.rpc(
    "next_invoice_number",
  );
  if (numErr || !numberRow) {
    console.error(numErr);
    return NextResponse.json({ error: "invoice_number" }, { status: 500 });
  }

  const { data: invoice, error: invErr } = await supabase
    .from("invoices")
    .insert({
      invoice_number: numberRow as string,
      locale: parsed.data.locale,
      path: "self_serve",
      status: "issued",
      service: pkg.service,
      description,
      amount_aed: money.amountAed,
      vat_aed: money.vatAed,
      total_aed: money.totalAed,
      vat_rate: vatRate,
      client_name: parsed.data.fullName,
      client_mobile: parsed.data.mobile,
      client_email: parsed.data.email,
      package_code: parsed.data.packageCode,
      hours: pkg.classes,
    })
    .select("*")
    .single();

  if (invErr || !invoice) {
    console.error(invErr);
    return NextResponse.json({ error: "invoice_create" }, { status: 500 });
  }

  const origin = publicOrigin(request);
  const successUrl = invoicePageUrl(origin, parsed.data.locale, invoice.id, true);
  const cancelUrl = `${origin}/${parsed.data.locale}/payment`;

  let session;
  try {
    session = await gateway.createCheckout({
      amountAed: money.totalAed,
      invoiceNumber: invoice.invoice_number,
      invoiceId: invoice.id,
      method: parsed.data.method,
      customerEmail: parsed.data.email,
      customerName: parsed.data.fullName,
      successUrl,
      cancelUrl,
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
    amount_aed: money.totalAed,
    status: "pending",
  });

  return NextResponse.json({ redirectUrl: session.redirectUrl, invoiceId: invoice.id });
}
