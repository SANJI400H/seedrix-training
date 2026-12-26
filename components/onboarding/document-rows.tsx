"use client";

import * as React from "react";
import { DOCUMENT_KINDS, MAX_DOCUMENT_BYTES, type DocumentKind } from "@/lib/documents/kinds";
import { shrinkPhoto } from "@/lib/documents/shrink";
import type { TEXT } from "@/lib/onboarding/fields";
import { cn } from "@/lib/utils";

const LABEL = { emirates_id: "docEmirates", permit: "docPermit", good_conduct: "docConduct" } as const satisfies Record<DocumentKind, keyof typeof TEXT>;
type State = "none" | "sending" | "done" | "type" | "size" | "failed";
const SAYS = { sending: "docSending", done: "docReceived", type: "docType", size: "docSize", failed: "docFailed" } as const;

/** Each file is sent as soon as it is chosen, so a weak connection never loses the answers. */
export function DocumentRows({ token, received, t }: { token: string; received: string[]; t: (k: keyof typeof TEXT) => string }) {
  const [state, setState] = React.useState<Record<string, State>>(() => Object.fromEntries(received.map((k) => [k, "done"])));
  const put = (k: string, s: State) => setState((o) => ({ ...o, [k]: s }));

  async function send(kind: DocumentKind, picked: File) {
    put(kind, "sending");
    const file = await shrinkPhoto(picked);
    if (file.size > MAX_DOCUMENT_BYTES) return put(kind, "size");
    const fd = new FormData();
    fd.set("token", token);
    fd.set("kind", kind);
    fd.set("file", file);
    try {
      const r = await fetch("/api/onboarding/document", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      put(kind, r.ok ? "done" : j.error === "type" || j.error === "size" ? j.error : "failed");
    } catch {
      put(kind, "failed");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {DOCUMENT_KINDS.map((k) => {
        const s = state[k] ?? "none";
        return (
          <div key={k} className="flex flex-col gap-1">
            <label htmlFor={`doc-${k}`} className="text-sm font-bold text-seedrix-darkest">
              {t(LABEL[k])}
            </label>
            <input
              id={`doc-${k}`}
              type="file"
              accept="application/pdf,image/*"
              disabled={s === "sending"}
              aria-describedby={`doc-${k}-s`}
              className="w-full max-w-full text-sm file:me-3 file:min-h-11 file:rounded-[8px] file:border file:border-seedrix-green file:bg-transparent file:px-4 file:font-bold file:text-seedrix-green"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) send(k, f);
              }}
            />
            <span id={`doc-${k}-s`} role="status" className={cn("text-sm", s === "done" ? "font-bold text-seedrix-dark-green" : s === "sending" ? "" : "font-bold text-red-700")}>
              {s === "none" ? "" : t(SAYS[s])}
            </span>
          </div>
        );
      })}
    </div>
  );
}
