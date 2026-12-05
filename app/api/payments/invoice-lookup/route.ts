import { NextResponse } from "next/server";
import { amountDue } from "@/lib/payments/settle-plan";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";
import { invoiceLookupSchema } from "@/lib/validation";

/** Last 9 digits of a phone number: the UAE/GCC national number without prefixes. */
function last9(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : null;
}

export async function POST(request: Request) {
  // 10 lookups per 15 minutes per visitor: plenty for a family, too few to guess.
  if (!allow(`invoice-lookup:${clientIp(request)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "too_many" }, { status: 429 });
  }

  const json = await request.json().catch(() => null);
  const parsed = invoiceLookupSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }

  const { data: invoice, error } = await supabase
    .from("invoices")
    .select(
      "id, invoice_number, service, description, total_aed, amount_paid, kind, student_id, status, recruit_name, client_name, client_mobile",
    )
    .eq("invoice_number", parsed.data.invoiceNumber.trim().toUpperCase())
    .maybeSingle();

  if (error || !invoice) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const onFile = last9(invoice.client_mobile);
  const provided = last9(parsed.data.mobile);
  if (!onFile || !provided || onFile !== provided) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json({
    id: invoice.id,
    invoiceNumber: invoice.invoice_number,
    service: invoice.service,
    description: invoice.description,
    totalAed: invoice.total_aed,
    amountDueAed: amountDue(invoice),
    status: invoice.status,
    recruitName: invoice.recruit_name,
    clientName: invoice.client_name,
  });
}
