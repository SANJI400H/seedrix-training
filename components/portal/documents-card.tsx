import { addTeacherDocument, removeTeacherDocument } from "@/app/admin/actions/documents";
import { ActionForm } from "@/components/portal/action-form";
import { DocumentInput } from "@/components/portal/document-input";
import { Card, Field, Pill, SectionTitle, inputCls } from "@/components/portal/ui";
import { DOCUMENT_KINDS, DOCUMENT_LABEL, type DocumentKind } from "@/lib/documents/kinds";
import { fmtDateTime } from "@/lib/ledger/dates";

export type DocumentRow = { id: string; kind: DocumentKind; mime: string; size_bytes: number; created_at: string; created_by: string | null };
export type ViewRow = { document_id: string; viewed_by: string; viewed_at: string };

export function DocumentList({ docs, views, who, teacherId }: { docs: DocumentRow[]; views: ViewRow[]; who: Map<string, string>; teacherId?: string }) {
  return (
    <ul className="flex flex-col gap-3">
      {DOCUMENT_KINDS.map((kind) => {
        const d = docs.find((x) => x.kind === kind);
        const seen = d ? views.filter((v) => v.document_id === d.id) : [];
        return (
          <li key={kind} className="text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <b>{DOCUMENT_LABEL[kind]}</b>
              {d ? (
                <>
                  <a href={`/admin/documents/${d.id}`} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-bold text-seedrix-green underline">
                    Open
                  </a>
                  <span className="text-seedrix-black/60">
                    added {fmtDateTime(d.created_at)} {d.created_by ? `by ${who.get(d.created_by) ?? "staff"}` : "by the teacher"}
                  </span>
                </>
              ) : (
                <Pill tone="warn">Missing</Pill>
              )}
            </div>
            {seen.length ? (
              <details className="mt-1">
                <summary className="cursor-pointer text-seedrix-black/60">
                  Opened {seen.length} time{seen.length > 1 ? "s" : ""}, last by {who.get(seen[0].viewed_by) ?? "staff"} {fmtDateTime(seen[0].viewed_at)}
                </summary>
                <ul className="mt-1 text-seedrix-black/60">
                  {seen.slice(0, 20).map((v, i) => (
                    <li key={i}>
                      {who.get(v.viewed_by) ?? "staff"}, {fmtDateTime(v.viewed_at)}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
            {d && teacherId ? (
              <details className="mt-1">
                <summary className="cursor-pointer text-red-700">Delete this file</summary>
                <ActionForm action={removeTeacherDocument.bind(null, teacherId, d.id)} submitLabel="Delete the file" submitVariant="outline">
                  <span className="text-seedrix-black/60">The file is deleted for good. The record of who opened it stays.</span>
                </ActionForm>
              </details>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function DocumentsCard({ teacherId, docs, views, who }: { teacherId: string; docs: DocumentRow[]; views: ViewRow[]; who: Map<string, string> }) {
  return (
    <Card className="border-red-200">
      <SectionTitle className="mb-1 text-red-800">Documents (owner and admins only)</SectionTitle>
      <p className="mb-3 text-sm text-seedrix-black/60">Files are private. A link works for one minute and every opening is recorded.</p>
      <DocumentList docs={docs} views={views} who={who} teacherId={teacherId} />
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-bold text-seedrix-darkest">Add or replace a document</summary>
        <div className="mt-3">
          <ActionForm action={addTeacherDocument.bind(null, teacherId)} submitLabel="Save document" resetOnSuccess>
            <Field label="Document">
              <select className={inputCls} name="kind">
                {DOCUMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {DOCUMENT_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="PDF, JPG or PNG, up to 4 MB">
              <DocumentInput name="file" />
            </Field>
          </ActionForm>
        </div>
      </details>
    </Card>
  );
}
