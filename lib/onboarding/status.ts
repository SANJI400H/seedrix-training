import type { FormKind } from "./schema";

export type FormStatus = "sent" | "changes" | "submitted" | "accepted" | "rejected" | "cancelled";
export type OnboardingFormRow = {
  id: string;
  kind: FormKind;
  token: string;
  recipient: string;
  phone: string | null;
  email: string | null;
  locale: "en" | "ar";
  rep_id: string | null;
  lead_id: string | null;
  for_client_id?: string | null;
  status: FormStatus;
  expires_at: string;
  data: Record<string, unknown>;
  terms_version: string | null;
  submitted_at: string | null;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  client_id: string | null;
  teacher_id: string | null;
  created_at: string;
};

export const FORM_STATUS: Record<FormStatus | "expired", { label: string; tone: "good" | "warn" | "bad" | "muted" | "info" }> = {
  sent: { label: "Waiting for answers", tone: "info" },
  changes: { label: "Changes asked for", tone: "info" },
  submitted: { label: "Review now", tone: "warn" },
  accepted: { label: "Accepted", tone: "good" },
  rejected: { label: "Rejected", tone: "bad" },
  cancelled: { label: "Cancelled", tone: "muted" },
  expired: { label: "Link expired", tone: "muted" },
};

export function formState(f: Pick<OnboardingFormRow, "status" | "expires_at">, now = Date.now()): FormStatus | "expired" {
  return (f.status === "sent" || f.status === "changes") && Date.parse(f.expires_at) <= now ? "expired" : f.status;
}
