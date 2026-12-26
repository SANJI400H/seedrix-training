import { savePayment } from "@/app/admin/actions/payments";
import { PaymentForm } from "@/components/portal/payment-form";
import { Card, PageHeader } from "@/components/portal/ui";
import { paidByStudent } from "@/lib/ledger/balances";
import { todayDubai } from "@/lib/ledger/dates";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { loadEnrolments, loadInvoices, loadPayRules, loadPayments, loadSettings, loadStaff, loadStudents } from "@/lib/portal/data";
import { enrolmentLabel, saleHistory } from "@/lib/portal/enrolments";
import { aed } from "@/lib/ledger/money";

export const metadata = { title: "Record payment" };
export const dynamic = "force-dynamic";

export default async function NewPaymentPage({ searchParams }: { searchParams: Promise<{ student?: string; invoice?: string }> }) {
  const { supabase, me } = await requireStaff();
  const sp = await searchParams;
  const [students, payments, staff, settings, invoices, enrolments, rules] = await Promise.all([
    loadStudents(supabase),
    loadPayments(supabase),
    loadStaff(supabase),
    loadSettings(supabase),
    loadInvoices(supabase),
    loadEnrolments(supabase),
    loadPayRules(supabase),
  ]);
  const openBills = invoices
    .filter((i) => i.kind === "bill" && (i.status === "issued" || i.status === "partial") && i.student_id)
    .map((i) => ({ id: i.id, student_id: i.student_id as string, label: `${i.invoice_number} · due AED ${aed(i.total_aed - i.amount_paid)} of ${aed(i.total_aed)}`, vat_rate: i.vat_rate }));
  const options = students
    .filter((s) => s.status !== "archived")
    .map((s) => ({
      id: s.id,
      name: s.name,
      agreed_fee: s.agreed_fee,
      paid: paidByStudent(s.id, payments),
      rep_id: s.rep_id,
      payer_name: s.payer_name,
      client_id: s.client_id,
    }));
  return (
    <>
      <PageHeader title="Record a payment" sub="Record it now, when the money arrives. Your name is saved with the entry." />
      <Card>
        <PaymentForm
          action={savePayment.bind(null, null)}
          students={options}
          staff={staff.filter((s) => s.active).map((s) => ({ id: s.id, full_name: s.full_name }))}
          oldPct={settings.sales_pct}
          rules={rules}
          history={saleHistory(payments, students)}
          vatRate={settings.vat_enabled && settings.trn ? settings.vat_rate : 0}
          defaultStudentId={sp.student}
          defaultRepId={me.staff.id}
          today={todayDubai()}
          canAssign={isManager(me.role)}
          openBills={openBills}
          defaultInvoiceId={sp.invoice}
          enrolments={enrolments.map((e) => ({ id: e.id, student_id: e.student_id, label: enrolmentLabel(e, students), active: e.status === "active" }))}
        />
      </Card>
    </>
  );
}
