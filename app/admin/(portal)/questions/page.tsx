import { answerQuestion } from "@/app/admin/actions/enrolments";
import { ActionForm } from "@/components/portal/action-form";
import { Card, Empty, Field, Money, PageHeader, Pill, SectionTitle, inputCls } from "@/components/portal/ui";
import { fmtDate } from "@/lib/ledger/dates";
import { requireManager } from "@/lib/portal/auth";
import { loadQuestions } from "@/lib/portal/data";
import type { RecordQuestion } from "@/lib/portal/types";

export const metadata = { title: "To confirm" };
export const dynamic = "force-dynamic";

function Question({ q }: { q: RecordQuestion }) {
  return (
    <Card className="flex flex-col gap-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        {q.topic ? <Pill>{q.topic}</Pill> : null}
        {q.record_ref ? <span className="font-mono text-xs text-seedrix-black/60">{q.record_ref}</span> : null}
        {q.amount !== null ? (
          <span>
            AED <Money value={q.amount} />
          </span>
        ) : null}
        {q.who ? <span className="text-seedrix-black/60">Ask: {q.who}</span> : null}
      </div>
      <p className="font-bold text-seedrix-darkest">{q.question}</p>
      {q.answer ? (
        <p className="text-seedrix-black/60">
          Answered by {q.answered_by ?? "the team"}
          {q.answered_on ? ` on ${fmtDate(q.answered_on)}` : ""}
        </p>
      ) : null}
      <ActionForm action={answerQuestion.bind(null, q.id)} submitLabel={q.answer ? "Change answer" : "Save answer"} submitVariant={q.answer ? "outline" : "primary"}>
        <Field label="Answer">
          <input className={inputCls} name="answer" required defaultValue={q.answer ?? ""} />
        </Field>
      </ActionForm>
    </Card>
  );
}

export default async function QuestionsPage() {
  const { supabase } = await requireManager();
  const all = await loadQuestions(supabase);
  const open = all.filter((q) => !q.answer);
  const done = all.filter((q) => q.answer);
  return (
    <>
      <PageHeader title="To confirm" sub={`${open.length} question(s) about old records still need an answer. After answering, correct the payment, payout or enrolment it is about.`} />
      {open.map((q) => (
        <Question key={q.id} q={q} />
      ))}
      {!open.length ? <Card><Empty title="Nothing to confirm" /></Card> : null}
      {done.length ? <SectionTitle>Answered</SectionTitle> : null}
      {done.map((q) => (
        <Question key={q.id} q={q} />
      ))}
    </>
  );
}
