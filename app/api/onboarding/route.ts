import { NextResponse } from "next/server";
import { notifyOnboarding } from "@/lib/email";
import { AGREEMENTS } from "@/lib/onboarding/fields";
import { TERMS_VERSION, checkForm, type FormKind } from "@/lib/onboarding/schema";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const MAX = 60_000;

/** { token } opens a form. { token, data } submits it. The token is the only way in. */
export async function POST(request: Request) {
  if (!allow(`onboarding:${clientIp(request)}`, 40, 10 * 60_000)) return reply({ error: "busy" }, 429);
  const text = await request.text();
  if (text.length > MAX) return reply({ error: "too_large" }, 413);
  let body: { token?: unknown; data?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return reply({ error: "invalid" }, 400);
  }
  const token = typeof body?.token === "string" ? body.token : "";
  if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: "closed" }, 404);
  const supabase = getSupabaseAdmin();
  if (!supabase) return reply({ error: "unavailable" }, 503);

  const { data: form, error } = await supabase.rpc("onboarding_open", { p_token: token });
  if (error) {
    console.error("onboarding open", error.code);
    return reply({ error: "unavailable" }, 503);
  }
  if (!form) return reply({ error: "closed" }, 404);
  const open = form.state === "sent" || form.state === "changes";
  if (body.data === undefined && open && form.kind === "teacher") {
    const { data: documents } = await supabase.rpc("onboarding_documents", { p_token: token });
    return reply({ ...form, documents: documents ?? [] });
  }
  if (body.data === undefined) return open ? reply(form) : reply({ error: "closed", state: form.state }, 410);
  if (!open) return reply({ error: "closed", state: form.state }, 410);

  const kind = form.kind as FormKind;
  const checked = checkForm(kind, body.data);
  if (!checked.data) return reply({ error: "invalid", fields: checked.errors }, 400);
  // the exact statements the person agreed to are kept with the answers
  const { data: saved, error: failed } = await supabase.rpc("onboarding_submit", { p_token: token, p_data: { ...checked.data, agreed: AGREEMENTS[kind].map((a) => a.label[form.locale === "ar" ? "ar" : "en"]) }, p_terms: TERMS_VERSION });
  if (failed) {
    console.error("onboarding submit", failed.code);
    return reply({ error: "unavailable" }, 503);
  }
  if (!saved) return reply({ error: "closed" }, 410);
  try {
    await notifyOnboarding(kind);
  } catch (e) {
    console.error("onboarding email", e instanceof Error ? e.message : "failed");
  }
  return reply({ ok: true });
}
