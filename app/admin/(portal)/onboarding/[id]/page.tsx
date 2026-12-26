import Link from "next/link";
import { notFound } from "next/navigation";
import { acceptOnboardingForm, changeOnboardingLink, returnOnboardingForm } from "@/app/admin/actions/onboarding-forms";
import { ActionForm } from "@/components/portal/action-form";
import { CopyLink } from "@/components/portal/copy-link";
import { DocumentList } from "@/components/portal/documents-card";
import { Card, Field, Notice, PageHeader, Pill, SectionTitle, inputCls, linkBtnOutline, linkBtnPrimary, textareaCls } from "@/components/portal/ui";
import { whatsappUrlFor } from "@/lib/invoices/message";
import { phoneKey } from "@/lib/leads/phone";
import { fmtDate, fmtDateTime } from "@/lib/ledger/dates";
import { AGREEMENTS, SECTIONS, STUDENT_FIELDS, formUrl, inviteText, type FormField } from "@/lib/onboarding/fields";
import { FORM_STATUS, formState, type OnboardingFormRow } from "@/lib/onboarding/status";
import { isManager, requireStaff } from "@/lib/portal/auth";
import { loadClients, loadDocuments, loadStaff, loadTeachersFull, staffByUser } from "@/lib/portal/data";
import { publicOrigin } from "@/lib/site-url";

export const dynamic = "force-dynamic";

function Answers({ fields, data }: { fields: FormField[]; data: Record<string, unknown> }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(10rem,auto)_1fr]">
      {fields.map((f) => {
        const raw = data[f.name];
        const v = f.options?.find((o) => o.value === raw)?.label.en ?? raw;
        return (
          <div key={f.name} className="contents">
            <dt className="text-seedrix-black/60">{f.label.en}</dt>
            <dd className="min-w-0 whitespace-pre-wrap break-words" dir="auto">
              {f.type === "date" && v ? fmtDate(String(v)) : v ? String(v) : "—"}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default async function OnboardingReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me } = await requireStaff();
  const manager = isManager(me.role);
  const { data } = await supabase.from("onboarding_forms").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const f = data as OnboardingFormRow;
  const state = formState(f);
  const open = state === "sent" || state === "changes";
  const [staff, existing] = await Promise.all([
    loadStaff(supabase),
    manager && f.status === "submitted" && f.kind !== "student" ? (f.kind === "client" ? loadClients(supabase) : loadTeachersFull(supabase)) : Promise.resolve([]),
  ]);
  const { docs, views } = manager && f.kind === "teacher" ? await loadDocuments(supabase, { form_id: id }) : { docs: [], views: [] };
  const key = phoneKey(String(f.data.phone ?? ""));
  const mail = String(f.data.email ?? "").toLowerCase();
  const people = existing as Array<{ id: string; name: string; phone: string | null; email: string | null }>;
  const same = people.filter((p) => (key && phoneKey(p.phone) === key) || (mail && p.email?.toLowerCase() === mail));
  const others = people.filter((p) => !same.includes(p));
  const link = formUrl(publicOrigin(), f.locale, f.token);
  const text = [inviteText(f.kind, f.locale, f.recipient, link), f.status === "changes" && f.review_note ? f.review_note : null].filter(Boolean).join("\n\n");
  const wa = whatsappUrlFor(f.phone, text);
  const students = (f.data.students as Array<Record<string, unknown>>) ?? [];
  const profile = f.client_id ? `/admin/clients/${f.client_id}` : f.teacher_id ? `/admin/teachers/${f.teacher_id}` : null;

  return (
    <>
      <PageHeader
        title={f.recipient}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            {{ client: "Client form", teacher: "Teacher form", student: "Student form" }[f.kind]}
            <Pill tone={FORM_STATUS[state].tone}>{FORM_STATUS[state].label}</Pill>
            {f.submitted_at ? <span>received {fmtDateTime(f.submitted_at)}</span> : null}
          </span>
        }
      >
        {profile && (manager || f.kind !== "teacher") ? (
          <Link href={profile} className={linkBtnPrimary}>
            Open profile
          </Link>
        ) : null}
      </PageHeader>

      {open ? (
        <Card className="flex flex-col gap-3">
          <SectionTitle>Send the link</SectionTitle>
          <p className="text-sm text-seedrix-black/60">
            It works until {fmtDate(f.expires_at.slice(0, 10))} and can be sent in once. Anyone with the link can fill in the form, so send it only to {f.recipient}.
          </p>
          <div className="flex flex-wrap gap-2">
            {wa ? (
              <a href={wa} target="_blank" rel="noreferrer" className={linkBtnPrimary}>
                Send on WhatsApp
              </a>
            ) : null}
            {f.email ? (
              <a href={`mailto:${f.email}?subject=${encodeURIComponent(f.locale === "ar" ? "نموذج سيدركس للتعليم" : "Your Seedrix Learning form")}&body=${encodeURIComponent(text)}`} className={linkBtnOutline}>
                Send by email
              </a>
            ) : null}
          </div>
          <CopyLink url={link} />
        </Card>
      ) : null}
      {open || state === "expired" || state === "cancelled" ? (
        <Card className="flex flex-wrap gap-3">
          <ActionForm action={changeOnboardingLink.bind(null, id, "renew")} submitLabel="Make a new link" submitVariant="outline">
            <span className="text-sm text-seedrix-black/60">The old link stops working. The new one lasts 14 days.</span>
          </ActionForm>
          {open ? (
            <ActionForm action={changeOnboardingLink.bind(null, id, "cancel")} submitLabel="Cancel link" submitVariant="outline">
              <span className="text-sm text-seedrix-black/60">Use this if it went to the wrong person.</span>
            </ActionForm>
          ) : null}
        </Card>
      ) : null}

      {f.review_note ? <Notice tone="info">Review note: {f.review_note}</Notice> : null}

      {f.submitted_at && f.status !== "rejected" ? (
        <>
          {SECTIONS[f.kind].map((s) => (
            <Card key={s.title.en}>
              <SectionTitle className="mb-3">{s.title.en}</SectionTitle>
              <Answers fields={s.fields.filter((x) => manager || x.name !== "iban")} data={f.data} />
              {f.status === "accepted" && s.fields.some((x) => x.name === "iban") ? (
                <p className="mt-2 text-sm text-seedrix-black/60">After acceptance, the IBAN is kept only on the teacher&apos;s profile.</p>
              ) : null}
            </Card>
          ))}
          {students.map((s, i) => (
            <Card key={i}>
              <SectionTitle className="mb-3">Student {students.length > 1 ? i + 1 : ""}</SectionTitle>
              <Answers fields={STUDENT_FIELDS} data={s} />
            </Card>
          ))}
          {f.data.notes ? (
            <Card>
              <SectionTitle className="mb-2">Other notes</SectionTitle>
              <p className="whitespace-pre-wrap text-sm" dir="auto">
                {String(f.data.notes)}
              </p>
            </Card>
          ) : null}
          {f.kind === "teacher" && manager && f.status !== "accepted" ? (
            <Card className="border-red-200">
              <SectionTitle className="mb-2 text-red-800">Documents (owner and admins only)</SectionTitle>
              <DocumentList docs={docs} views={views} who={staffByUser(staff)} />
            </Card>
          ) : null}
          <Card>
            <SectionTitle className="mb-2">Agreed and signed</SectionTitle>
            <ul className="list-disc ps-5 text-sm">
              {/* the wording the person saw; forms from before this was kept show today's wording */}
              {((f.data.agreed as string[] | undefined) ?? AGREEMENTS[f.kind].map((a) => a.label.en)).map((a) => (
                <li key={a} dir="auto">
                  {a}
                </li>
              ))}
            </ul>
            {f.kind !== "teacher" ? (
              <p className="mt-2 text-sm">
                News and offers: <b>{f.data.marketing_ok === true ? "yes, agreed" : "no"}</b>
              </p>
            ) : null}
            <p className="mt-2 text-sm" dir="auto">
              Signed: <b>{String(f.data.signature ?? "")}</b> · wording version {f.terms_version} · {fmtDateTime(f.submitted_at)}
            </p>
          </Card>
        </>
      ) : null}

      {f.status === "submitted" && manager ? (
        <>
          <Card className="flex flex-col gap-3 border-seedrix-green">
            <SectionTitle>{f.kind === "student" ? "Accept and add the student" : "Accept and create the profile"}</SectionTitle>
            {same.length ? <Notice tone="warn">Someone with this phone or email is already in the CRM. Choose that profile so it isn&apos;t added twice.</Notice> : null}
            <p className="text-sm text-seedrix-black/60">
              {f.kind === "student"
                ? "This adds the student to the client, or fills in the student they already have with the same name."
                : f.kind === "client"
                ? "This creates the client and each student. Add the course and teacher on the student's page afterwards."
                : "The teacher is added as “onboarding”. ID, certificates, demo class, contract and your approval are still needed."}
              {f.kind === "student" ? null : " Using an existing profile replaces its name and phone, and other details they filled in."}
            </p>
            <ActionForm action={acceptOnboardingForm.bind(null, id, f.kind)} submitLabel="Accept">
              {f.kind === "student" ? <input type="hidden" name="existing" value="new" /> : <Field label="Profile">
                <select className={inputCls} name="existing" required defaultValue={same.length ? "" : "new"}>
                  {same.length ? <option value="">Choose…</option> : null}
                  {same.map((p) => (
                    <option key={p.id} value={p.id}>
                      Same person: {p.name} {p.phone ?? ""}
                    </option>
                  ))}
                  <option value="new">Create a new profile</option>
                  {others.map((p) => (
                    <option key={p.id} value={p.id}>
                      Use {p.name} {p.phone ?? ""}
                    </option>
                  ))}
                </select>
              </Field>}
              <Field label="Private note (optional)">
                <input className={inputCls} name="note" />
              </Field>
            </ActionForm>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <SectionTitle className="mb-2">Ask for changes</SectionTitle>
              <ActionForm action={returnOnboardingForm.bind(null, id, false)} submitLabel="Ask for changes" submitVariant="outline">
                <Field label="What should they correct?" hint="They will see this note.">
                  <textarea className={textareaCls} name="note" required />
                </Field>
              </ActionForm>
            </Card>
            <Card>
              <SectionTitle className="mb-2">Reject</SectionTitle>
              <ActionForm action={returnOnboardingForm.bind(null, id, true)} submitLabel="Reject and delete answers" submitVariant="outline">
                <Field label="Reason (private)">
                  <textarea className={textareaCls} name="note" required />
                </Field>
              </ActionForm>
            </Card>
          </div>
        </>
      ) : f.status === "submitted" ? (
        <Notice tone="info">The owner or an admin will review this form.</Notice>
      ) : null}
      {f.reviewed_at ? (
        <p className="text-sm text-seedrix-black/60">
          Reviewed {fmtDateTime(f.reviewed_at)} by {(f.reviewed_by && staffByUser(staff).get(f.reviewed_by)) || "the team"}
        </p>
      ) : null}
    </>
  );
}
