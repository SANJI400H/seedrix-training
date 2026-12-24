"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { toE164 } from "@/lib/leads/phone";
import type { ActionState } from "@/lib/portal/action-state";
import { isManager, requireManager, requireStaff } from "@/lib/portal/auth";
import { dbError, formObject, optText, optUuid, reqText, zodErrors } from "@/lib/portal/forms";

const newForm = z.object({
  kind: z.enum(["client", "teacher"]),
  recipient: reqText("Name"),
  phone: optText,
  email: z.string().email("Enter a valid email").optional().transform((v) => v ?? null),
  locale: z.enum(["en", "ar"]),
  rep_id: optUuid,
  lead_id: optUuid,
});

export async function createOnboardingForm(_: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase, me } = await requireStaff();
  const parsed = newForm.safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const v = parsed.data;
  const manager = isManager(me.role);
  if (v.kind === "teacher" && !manager) return { error: "Only the owner or an admin can invite teachers." };
  const { data, error } = await supabase
    .from("onboarding_forms")
    .insert({ ...v, phone: v.phone ? (toE164(v.phone) ?? v.phone) : null, rep_id: v.kind === "teacher" ? null : manager ? v.rep_id : me.staff.id })
    .select("id")
    .single();
  if (error || !data) return dbError(error, "Couldn't create the link.");
  revalidatePath("/admin/onboarding");
  redirect(`/admin/onboarding/${data.id}`);
}

export async function changeOnboardingLink(id: string, action: "renew" | "cancel"): Promise<ActionState> {
  const { supabase } = await requireStaff();
  const { error } = await supabase.rpc("onboarding_link", { p_form: id, p_action: action });
  if (error) return dbError(error);
  revalidatePath(`/admin/onboarding/${id}`);
  return { ok: true, message: action === "renew" ? "New link ready. The old one no longer works." : "Link cancelled." };
}

export async function returnOnboardingForm(id: string, reject: boolean, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const parsed = z.object({ note: reqText("Note") }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { error } = await supabase.rpc("onboarding_return", { p_form: id, p_reject: reject, p_note: parsed.data.note });
  if (error) return dbError(error);
  revalidatePath("/admin", "layout");
  return { ok: true, message: reject ? "Rejected. The answers were deleted." : "The link is open again. Send it with your note." };
}

export async function acceptOnboardingForm(id: string, kind: "client" | "teacher", _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const parsed = z.object({ existing: z.union([z.literal("new"), z.string().uuid()], { errorMap: () => ({ message: "Choose a new or an existing profile" }) }), note: optText }).safeParse(formObject(fd));
  if (!parsed.success) return zodErrors(parsed.error);
  const { data, error } = await supabase.rpc("onboarding_accept", {
    p_form: id,
    p_existing: parsed.data.existing === "new" ? null : parsed.data.existing,
    p_note: parsed.data.note,
  });
  if (error || !data) return dbError(error, "Couldn't create the profile.");
  revalidatePath("/admin", "layout");
  redirect(`/admin/${kind === "client" ? "clients" : "teachers"}/${data}`);
}
