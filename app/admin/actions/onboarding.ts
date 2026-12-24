"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/lib/portal/action-state";
import { requireManager, requireStaff } from "@/lib/portal/auth";
import { dbError, isoDate, optText } from "@/lib/portal/forms";
import { ONBOARDING, type OnboardingEntity } from "@/lib/portal/onboarding";

export async function saveOnboarding(entity: OnboardingEntity, id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const fields = Object.prototype.hasOwnProperty.call(ONBOARDING, entity) ? ONBOARDING[entity] : null;
  if (!fields) return { error: "Unknown record" };
  const { supabase, me } = entity === "teachers" ? await requireManager() : await requireStaff();
  const row: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.ownerOnly && me.role !== "owner") continue;
    const raw = String(fd.get(f.name) ?? "").trim();
    if (f.kind === "check") row[f.name] = raw === "on";
    else if (f.kind === "date") {
      if (raw && !isoDate.safeParse(raw).success) return { error: `${f.label}: use a valid date` };
      row[f.name] = raw || null;
    } else row[f.name] = optText.parse(raw.slice(0, 5000));
  }
  const { data, error } = await supabase.from(entity).update(row).eq("id", id).select("id");
  if (error) return dbError(error);
  if (!data?.length) return { error: "You can't change this record." };
  revalidatePath(`/admin/${entity}/${id}`);
  return { ok: true, message: "Saved" };
}
