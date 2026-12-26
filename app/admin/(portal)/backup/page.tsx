import { ImportMaster } from "@/components/portal/import-master";
import { Card, PageHeader, SectionTitle, linkBtnPrimary } from "@/components/portal/ui";
import { requireOwner } from "@/lib/portal/auth";

export const metadata = { title: "Import & backup" };
export const dynamic = "force-dynamic";

export default async function BackupPage() {
  await requireOwner();
  return (
    <>
      <PageHeader title="Import & backup" sub="Owner only. The CRM is the main record; the workbook is the copy." />
      <Card className="flex flex-col gap-2">
        <SectionTitle>Download a backup</SectionTitle>
        <p className="text-sm text-seedrix-black/60">
          An Excel file with every client, student, teacher, lead, enrolment, payment, payout and class. It leaves out teachers&apos; bank details. It includes
          commission and teacher pay, so don&apos;t share it with the whole team.
        </p>
        <form action="/admin/backup/export" method="get">
          <button type="submit" className={linkBtnPrimary}>
            Download workbook
          </button>
        </form>
      </Card>
      <Card className="flex flex-col gap-3">
        <SectionTitle>Import a workbook</SectionTitle>
        <p className="text-sm text-seedrix-black/60">
          Import the Wio statement on the Bank page first, so payments can be matched to it. Rows are recognised by their ID, so importing the same file again
          adds nothing twice.
        </p>
        <ImportMaster />
      </Card>
    </>
  );
}
