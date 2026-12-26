"use client";

import * as React from "react";
import { importMaster, type ImportState } from "@/app/admin/actions/backup";
import { Field, Notice, Pill, Table, Td, Th, inputCls } from "@/components/portal/ui";
import { Button } from "@/components/ui/button";

const LABEL: Record<string, string> = {
  new: "New", changed: "Updated", unchanged: "No change", different: "Different in CRM", held: "On hold", rejected: "Rejected", matched: "Matched to bank",
};
const ORDER = Object.keys(LABEL);
const LOOK = ["rejected", "held", "different", "changed"];

export function ImportMaster() {
  const form = React.useRef<HTMLFormElement>(null);
  const [state, setState] = React.useState<ImportState>({});
  const [pending, start] = React.useTransition();

  function run(mode: "preview" | "import") {
    if (!form.current?.reportValidity()) return;
    const fd = new FormData(form.current);
    fd.set("mode", mode);
    start(async () => {
      try {
        setState(await importMaster(fd));
      } catch {
        setState({ error: "The import did not finish. Check the records before trying again." });
      }
    });
  }

  const report = state.report ?? [];
  const tabs = [...new Set(report.map((r) => r.tab))];
  const attention = report.filter((r) => LOOK.includes(r.action));
  const ready = !!state.report && !state.committed && !pending;

  return (
    <div className="flex flex-col gap-3">
      <form ref={form} onChange={() => setState({})} onSubmit={(e) => { e.preventDefault(); run("preview"); }} className="flex flex-col gap-3">
        <Field label="Master or team workbook (.xlsx)">
          <input type="file" name="file" accept=".xlsx" className="text-sm" />
        </Field>
        <Field label="Or paste a private link" hint="A signed link to the import storage. It stops working after 15 minutes.">
          <input type="url" name="link" autoComplete="off" className={inputCls} />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="overwrite" className="mt-0.5 h-4 w-4" />
          <span>
            Where the CRM and the workbook differ, use the workbook&apos;s value. Leave this off to fill only what is empty in the CRM. Amounts and dates of saved
            payments never change here.
          </span>
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant={ready ? "outline" : "primary"} disabled={pending} className="h-11 md:h-10">
            {pending ? "Working…" : "Preview"}
          </Button>
          {ready ? (
            <Button type="button" onClick={() => run("import")} className="h-11 md:h-10">
              Import now
            </Button>
          ) : null}
        </div>
      </form>

      <div aria-live="polite" className="flex flex-col gap-3">
        {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
        {state.report ? (
          <Notice tone={state.committed ? "good" : "info"}>
            {state.committed ? "Import finished. Every change is in the activity log." : "Preview only: nothing has been saved. Check the list, then choose Import now."}
          </Notice>
        ) : null}
        {state.problems?.length ? (
          <Notice tone="warn">
            <b>{state.problems.length} workbook row(s) will be left out until they are corrected:</b>
            <ul className="mt-1 list-disc ps-5">
              {state.problems.slice(0, 50).map((p, i) => (
                <li key={i}>
                  {p.tab}, row {p.row}
                  {p.ref ? ` (${p.ref})` : ""}: {p.message}
                </li>
              ))}
            </ul>
          </Notice>
        ) : null}
        {report.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Tab</Th>
                {ORDER.map((a) => (
                  <Th key={a} num>
                    {LABEL[a]}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tabs.map((t) => (
                <tr key={t}>
                  <Td className="font-bold">{t}</Td>
                  {ORDER.map((a) => (
                    <Td key={a} num>
                      {report.filter((r) => r.tab === t && r.action === a).length || "—"}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        {attention.length ? (
          <Table>
            <thead>
              <tr>
                <Th>Record</Th>
                <Th>Result</Th>
                <Th>Why</Th>
              </tr>
            </thead>
            <tbody>
              {attention
                .sort((a, b) => LOOK.indexOf(a.action) - LOOK.indexOf(b.action))
                .slice(0, 200)
                .map((r, i) => (
                  <tr key={i}>
                    <Td>
                      <span className="font-mono text-xs">{r.ref}</span> {r.name}
                    </Td>
                    <Td>
                      <Pill tone={r.action === "rejected" ? "bad" : r.action === "changed" ? "info" : "warn"}>{LABEL[r.action]}</Pill>
                    </Td>
                    <Td>{r.detail}</Td>
                  </tr>
                ))}
            </tbody>
          </Table>
        ) : null}
      </div>
    </div>
  );
}
