import { NextResponse } from "next/server";
import { z } from "zod";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

const bodySchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/),
  answer: z.object({ id: z.string().uuid(), ok: z.boolean(), note: z.string().max(500).optional() }).optional(),
});

/** { token } shows one course's classes. { token, answer } confirms or disputes one. The token is the only way in. */
export async function POST(request: Request) {
  if (!allow(`classes:${clientIp(request)}`, 120, 10 * 60_000)) return reply({ error: "busy" }, 429);
  const text = await request.text();
  if (text.length > 4_000) return reply({ error: "too_large" }, 413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return reply({ error: "invalid" }, 400);
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return reply({ error: "closed" }, 404);
  const { token, answer } = parsed.data;
  if (answer && !answer.ok && !answer.note?.trim()) return reply({ error: "note" }, 400);
  const supabase = getSupabaseAdmin();
  if (!supabase) return reply({ error: "unavailable" }, 503);
  let saved = true;
  if (answer) {
    const { data, error } = await supabase.rpc("class_link_answer", { p_token: token, p_class: answer.id, p_ok: answer.ok, p_note: answer.note ?? null });
    if (error) {
      console.error("class answer", error.code);
      return reply({ error: "unavailable" }, 503);
    }
    saved = data === true;
  }
  const { data, error } = await supabase.rpc("class_link_open", { p_token: token });
  if (error) {
    console.error("class link", error.code);
    return reply({ error: "unavailable" }, 503);
  }
  if (!data || data.state !== "open") return reply({ error: "closed" }, 410);
  return reply({ course: data.course, package_classes: data.package_classes, classes: data.classes, saved }, saved ? 200 : 409);
}
