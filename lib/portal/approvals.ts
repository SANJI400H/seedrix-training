import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import type { ActionState } from "./action-state";
import { dbError } from "./forms";
import type { ApprovalKind } from "./types";

type DbError = { message?: string; code?: string; hint?: string | null } | null | undefined;
type Request = { kind: ApprovalKind; table: "teachers" | "enrolments" | "payouts" | "classes"; id: string | null; row: object };

/** Send a change to the owner. The database checks who may ask and which fields count. */
export async function askOwner(supabase: SupabaseClient, fd: FormData, r: Request): Promise<ActionState> {
  const reason = String(fd.get("approval_reason") ?? "").trim();
  if (!reason) return { approval: "The owner has to approve this." };
  const { error } = await supabase.rpc("request_approval", { p_kind: r.kind, p_table: r.table, p_target: r.id, p_payload: r.row, p_reason: reason.slice(0, 1000) });
  if (error) return dbError(error);
  revalidatePath("/admin/approvals");
  return { ok: true, message: "Sent to the owner. Nothing changes until they approve it. You can follow it on the Approvals page." };
}

/** After a save was refused: offer to ask the owner when that is the reason, else explain the error. */
export async function ownerOr(supabase: SupabaseClient, fd: FormData, error: DbError, r: Request): Promise<ActionState> {
  if (error?.hint !== "OWNER_APPROVAL") return dbError(error);
  return fd.get("approval_reason") ? askOwner(supabase, fd, r) : { approval: error.message };
}
