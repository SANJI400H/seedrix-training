import { notifyPermits } from "@/lib/email";
import { purgeDocuments } from "@/lib/documents/store";
import { getSupabaseAdmin } from "@/lib/supabase";

/** Emails the owner once at 60, 30 and 7 days before a permit runs out, and once when it has. The dashboard always shows them. */
export async function permitAlerts() {
  const supabase = getSupabaseAdmin();
  // without an email key nothing is taken, so the first email after it is set still includes these
  if (!supabase || !process.env.RESEND_API_KEY) return;
  const { data, error } = await supabase.rpc("permit_alerts_due");
  if (error) return console.error("permit alerts", error.code);
  const rows = (data ?? []) as Array<{ teacher: string; expires_on: string; days_left: number }>;
  if (!rows.length) return;
  const { data: owners } = await supabase.from("staff").select("email").eq("role", "owner").eq("active", true);
  await notifyPermits((owners ?? []).map((o) => o.email as string).filter(Boolean), rows);
}

export async function daily() {
  await purgeDocuments();
  await permitAlerts();
}
