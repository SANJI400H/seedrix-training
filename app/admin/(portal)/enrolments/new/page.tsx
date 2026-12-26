import { saveEnrolment } from "@/app/admin/actions/enrolments";
import { ActionForm } from "@/components/portal/action-form";
import { EnrolmentFields } from "@/components/portal/enrolment-fields";
import { Card, PageHeader } from "@/components/portal/ui";
import { requireManager } from "@/lib/portal/auth";
import { loadPricing, loadStaff, loadStudents, loadTeachers } from "@/lib/portal/data";

export const metadata = { title: "New enrolment" };
export const dynamic = "force-dynamic";

export default async function NewEnrolmentPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  const { supabase } = await requireManager();
  const sp = await searchParams;
  const [students, teachers, staff, pricing] = await Promise.all([loadStudents(supabase), loadTeachers(supabase), loadStaff(supabase), loadPricing(supabase)]);
  return (
    <>
      <PageHeader title="New enrolment" sub="Add one for every new course and every renewal." />
      <Card>
        <ActionForm action={saveEnrolment.bind(null, null)} submitLabel="Create enrolment">
          <EnrolmentFields students={students} teachers={teachers} staff={staff} pricing={pricing} defaultStudentId={sp.student} />
        </ActionForm>
      </Card>
    </>
  );
}
