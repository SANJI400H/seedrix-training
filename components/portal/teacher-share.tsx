"use client";

import { useState } from "react";
import { confirmTeacherShare } from "@/app/admin/actions/payments";
import { ActionForm, FieldError } from "@/components/portal/action-form";
import { Field, Grid, inputCls } from "@/components/portal/ui";
import { aed } from "@/lib/ledger/money";
import { suggestTeacherShare, type PayUnit } from "@/lib/ledger/share";
import { previewSplit, type SplitExtras } from "@/lib/ledger/split";

/** Owner/admin: enter the missing teacher share, starting from the teacher's agreed rate when known. */
export function TeacherShareForm({
  paymentId,
  amount,
  total,
  salesPct,
  teacherName,
  rate,
  unit,
  units: knownUnits,
  extras,
}: {
  paymentId: string;
  amount: number;
  total: number | null;
  salesPct: number;
  teacherName: string | null;
  rate: number | null;
  unit: PayUnit | null;
  units: number | null;
  extras?: SplitExtras;
}) {
  const [units, setUnits] = useState(knownUnits ? String(knownUnits) : "");
  const suggestion = suggestTeacherShare({ amount, total, rate, unit, units: Number(units) || null });
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (suggestion?.share != null ? String(suggestion.share) : "");
  const split = value === "" ? null : previewSplit(amount, Number(value), salesPct, extras);

  return (
    <ActionForm action={confirmTeacherShare.bind(null, paymentId)} submitLabel="Confirm teacher share">
      <p className="text-sm">
        {suggestion
          ? suggestion.share != null
            ? `Suggested for ${teacherName}: AED ${aed(suggestion.share)} (${suggestion.explain}). Check it before you confirm.`
            : suggestion.explain
          : teacherName
            ? `${teacherName} has no agreed rate and pay unit on their profile, so there is no suggestion.`
            : "No teacher is set on this student, so there is no suggestion."}
      </p>
      <Grid>
        {rate && unit && unit !== "course" ? (
          <Field label={unit === "class" ? "Classes on this invoice" : "Hours on this invoice"} hint="Used only to work out the suggestion.">
            <input className={inputCls} type="number" min="1" step="1" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value)} />
          </Field>
        ) : null}
        <Field label="Teacher's share (AED)">
          <input
            className={inputCls}
            name="teacher_share"
            type="number"
            min="0"
            max={amount}
            step="0.01"
            inputMode="decimal"
            required
            value={value}
            onChange={(e) => setTyped(e.target.value)}
          />
          <FieldError name="teacher_share" />
        </Field>
      </Grid>
      {split?.error === null ? (
        <p className="text-sm text-seedrix-black/70">
          After this: commission AED {aed(split.commission)} ({salesPct}%), academy AED {aed(split.academy)}.
        </p>
      ) : null}
    </ActionForm>
  );
}
