"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/portal/action-state";
import { requireManager } from "@/lib/portal/auth";
import { dbError } from "@/lib/portal/forms";

/** The owner approves or refuses; the person who asked can only take it back. The database checks both. */
export async function decideApproval(id: string, approve: boolean, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const note = String(fd.get("note") ?? "").trim().slice(0, 1000);
  const { error } = await supabase.rpc("decide_approval", { p_id: id, p_approve: approve, p_note: note || null });
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, message: approve ? "Approved and saved." : "Closed. Nothing was changed." };
}
