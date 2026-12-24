import { savePayout } from "@/app/admin/actions/payouts";
import { PayoutForm } from "@/components/portal/payout-form";
import { Card, PageHeader } from "@/components/portal/ui";
import { todayDubai } from "@/lib/ledger/dates";
import { requireManager } from "@/lib/portal/auth";
import { loadEnrolments, loadLedger } from "@/lib/portal/data";
import { enrolmentLabel } from "@/lib/portal/enrolments";
import { paymentOptions, payoutLikes } from "@/lib/portal/payout-options";

export const metadata = { title: "Record payout" };
export const dynamic = "force-dynamic";

export default async function NewPayoutPage({ searchParams }: { searchParams: Promise<{ payment?: string }> }) {
  const { supabase } = await requireManager();
  const sp = await searchParams;
  const [ledger, enrolments] = await Promise.all([loadLedger(supabase), loadEnrolments(supabase)]);
  return (
    <>
      <PageHeader title="Record a payout" sub="Teacher pay, commission, refunds or other money sent out of the account." />
      <Card>
        <PayoutForm
          action={savePayout.bind(null, null)}
          payments={paymentOptions(ledger)}
          payouts={payoutLikes(ledger)}
          teachers={ledger.teachers.filter((t) => t.active).map((t) => ({ id: t.id, name: t.name }))}
          staff={ledger.staff.filter((s) => s.active).map((s) => ({ id: s.id, full_name: s.full_name }))}
          today={todayDubai()}
          defaultPaymentId={sp.payment}
          enrolments={enrolments.map((e) => ({ id: e.id, label: enrolmentLabel(e, ledger.students) }))}
        />
      </Card>
    </>
  );
}
