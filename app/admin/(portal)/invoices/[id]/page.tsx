import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelBill, recordWebsitePayment } from "@/app/admin/actions/invoices";
import { ActionForm } from "@/components/portal/action-form";
import { InvoiceStatusPill, MethodLabel } from "@/components/portal/bits";
import { SendInvoice } from "@/components/portal/send-invoice";
import { Card, Field, Grid, Kpi, Money, Notice, PageHeader, SectionTitle, Table, Td, Th, inputCls, linkBtnOutline, linkBtnPrimary } from "@/components/portal/ui";
import { fmtDate, fmtDateTime, todayDubai } from "@/lib/ledger/dates";
import { loadInvoiceDoc, publicInvoiceUrl } from "@/lib/invoices/document";
import { clientLocale } from "@/lib/invoices/message";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { loadStaff, staffByUser } from "@/lib/portal/data";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Send = { id: string; channel: string; recipient: string | null; ok: boolean; error: string | null; created_at: string; created_by: string | null };

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, me } = await requireStaff();
  const doc = await loadInvoiceDoc(supabase, id);
  if (!doc) notFound();
  const [{ data: sends }, staff] = await Promise.all([
    supabase.from("invoice_sends").select("*").eq("invoice_id", id).order("created_at", { ascending: false }),
    loadStaff(supabase),
  ]);
  const who = staffByUser(staff);
  const { invoice: inv, progress, client, student, course } = doc;
  const phone = client?.whatsapp ?? client?.phone ?? (inv.client_mobile !== "-" ? inv.client_mobile : "");
  const website = !inv.kind;
  const isBill = inv.kind !== "receipt";

  return (
    <>
      <PageHeader
        title={`${isBill ? "Invoice" : "Payment receipt"} ${inv.invoice_number}`}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <InvoiceStatusPill status={inv.status} />
            <span>Issued {fmtDate(inv.created_at.slice(0, 10))}</span>
            {student ? (
              <span>
                · for{" "}
                <Link href={`/admin/students/${student.id}`} className="font-bold text-seedrix-green underline">
                  {student.name}
                </Link>
              </span>
            ) : null}
          </span>
        }
      >
        <a href={`/admin/invoices/${id}/pdf`} className={linkBtnPrimary}>
          Download PDF
        </a>
        <a href={`/admin/invoices/${id}/pdf?inline=1`} target="_blank" rel="noopener" className={linkBtnOutline}>
          View PDF
        </a>
      </PageHeader>
      {sp.error === "phone" ? <Notice tone="bad">Add a phone number to open WhatsApp.</Notice> : null}
      {sp.error === "cancelled" ? <Notice tone="bad">This invoice is cancelled, so it can&apos;t be sent.</Notice> : null}
      {doc.amended ? <Notice tone="warn">The payment on this receipt was edited after it was issued; the PDF shows the correction.</Notice> : null}

      {website && inv.status !== "cancelled" && isManager(me.role) ? (
        <Card className="border-amber-300 bg-amber-50">
          <SectionTitle className="mb-1">{inv.status === "paid" ? "Paid, but not in the ledger yet" : "Record the payment for this website invoice"}</SectionTitle>
          <p className="mb-3 text-sm">
            This adds the payment, and the client, student and course if they are new. Check the money reached the company account first. The teacher
            share is entered afterwards.
          </p>
          <ActionForm action={recordWebsitePayment.bind(null, id)} submitLabel="Record payment">
            <Grid cols={4}>
              <Field label="Date received">
                <input className={inputCls} type="date" name="paid_on" required max={todayDubai()} defaultValue={todayDubai()} />
              </Field>
              <Field label="Amount (AED)">
                <input className={inputCls} type="number" step="0.01" min={inv.total_aed} name="amount" required defaultValue={inv.total_aed} />
              </Field>
              <Field label="How">
                <select className={inputCls} name="method" defaultValue="bank_transfer">
                  <option value="bank_transfer">Bank transfer to Wio</option>
                  <option value="card">Card / payment link</option>
                </select>
              </Field>
              <Field label="Bank reference (optional)">
                <input className={inputCls} name="bank_ref" />
              </Field>
            </Grid>
          </ActionForm>
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Kpi label="Invoice total" value={inv.total_aed} note={inv.vat_rate > 0 ? `incl. VAT ${inv.vat_rate}% (${inv.vat_aed.toFixed(2)})` : "No VAT"} />
        <Kpi label="Paid" value={progress.paid} />
        <Kpi label={isBill ? "Still due" : "Course balance"} value={isBill ? progress.due : (course?.balance ?? 0)} tone={(isBill ? progress.due : (course?.balance ?? 0)) > 0 ? "warn" : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <SectionTitle className="mb-2">Send to the client</SectionTitle>
          {inv.status === "cancelled" ? (
            <p className="text-sm text-seedrix-black/55">This invoice is cancelled, so it can&apos;t be sent.</p>
          ) : (
          <SendInvoice
            invoiceId={id}
            phone={phone ?? ""}
            email={client?.email ?? inv.client_email ?? ""}
            links={{ en: publicInvoiceUrl(id, "en"), ar: publicInvoiceUrl(id, "ar") }}
            defaultLocale={clientLocale(client?.preferred_language)}
            linkLabel="Client link (shows status, lets them pay or download the PDF)"
          />
          )}
        </Card>
        <Card>
          <SectionTitle className="mb-2">Payments against this invoice</SectionTitle>
          {doc.payments.length ? (
            <ul className="flex flex-col gap-1 text-sm">
              {doc.payments.map((p) => (
                <li key={p.id} className={cn("flex flex-wrap items-center justify-between gap-2", p.void && "text-seedrix-black/40 line-through")}>
                  <Link href={`/admin/payments/${p.id}`} className="font-bold hover:underline">
                    {fmtDate(p.paid_on)}
                  </Link>
                  <span className="text-xs">
                    <MethodLabel method={p.method} />
                    {p.bank_ref ? ` · ref ${p.bank_ref}` : ""}
                  </span>
                  <Money value={p.amount} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-seedrix-black/55">No payment recorded against it yet.</p>
          )}
          {isBill && inv.status !== "paid" && inv.status !== "cancelled" && student ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/admin/payments/new?student=${student.id}&invoice=${id}`} className={linkBtnPrimary}>
                Record payment for this invoice
              </Link>
              {!doc.payments.some((p) => !p.void) ? (
                <ActionForm action={cancelBill.bind(null, id)} submitLabel="Cancel invoice" submitVariant="outline">
                  <span />
                </ActionForm>
              ) : null}
            </div>
          ) : null}
        </Card>
      </div>

      <section className="flex flex-col gap-2">
        <SectionTitle>Sent</SectionTitle>
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>How</Th>
              <Th>To</Th>
              <Th>By</Th>
              <Th>Result</Th>
            </tr>
          </thead>
          <tbody>
            {((sends ?? []) as Send[]).map((s) => (
              <tr key={s.id}>
                <Td>{fmtDateTime(s.created_at)}</Td>
                <Td>{s.channel === "link" ? "Link copied" : s.channel === "email" ? "Email" : "WhatsApp"}</Td>
                <Td>{s.recipient ?? "—"}</Td>
                <Td>{s.created_by ? who.get(s.created_by) : "—"}</Td>
                <Td className={s.ok ? "" : "text-red-700"}>{s.ok ? (s.channel === "email" ? "Sent" : "Opened") : s.error}</Td>
              </tr>
            ))}
            {!sends?.length ? (
              <tr>
                <Td colSpan={5} className="text-center text-seedrix-black/55">
                  Not sent yet.
                </Td>
              </tr>
            ) : null}
          </tbody>
        </Table>
      </section>
    </>
  );
}
