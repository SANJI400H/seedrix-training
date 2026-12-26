import { NextResponse } from "next/server";
import { DOCUMENT_KINDS, MAX_DOCUMENT_BYTES } from "@/lib/documents/kinds";
import { deleteFile, purgeDocuments, storeDocument } from "@/lib/documents/store";
import { allow, clientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** One document from a teacher's own form. The link's token is the only way in, and files never come back out here. */
export async function POST(request: Request) {
  if (!allow(`onboarding-file:${clientIp(request)}`, 20, 10 * 60_000)) return reply({ error: "busy" }, 429);
  if (Number(request.headers.get("content-length") ?? Infinity) > MAX_DOCUMENT_BYTES + 20_000) return reply({ error: "size" }, 413);
  const fd = await request.formData().catch(() => null);
  const token = String(fd?.get("token") ?? "");
  const kind = DOCUMENT_KINDS.find((k) => k === fd?.get("kind"));
  const file = fd?.get("file");
  if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: "closed" }, 404);
  if (!kind || !(file instanceof File)) return reply({ error: "type" }, 400);
  const supabase = getSupabaseAdmin();
  if (!supabase) return reply({ error: "storage" }, 503);
  // check the link before anything is stored
  const { data: form } = await supabase.rpc("onboarding_open", { p_token: token });
  if (form?.kind !== "teacher" || (form.state !== "sent" && form.state !== "changes")) return reply({ error: "closed" }, 410);
  const stored = await storeDocument(file, "forms");
  if ("error" in stored) return reply(stored, stored.error === "storage" ? 503 : 400);
  const { data: ok, error } = await supabase.rpc("onboarding_document_add", { p_token: token, p_kind: kind, p_path: stored.path, p_mime: stored.mime, p_size: stored.size });
  if (error || !ok) {
    await deleteFile(stored.path);
    return error ? reply({ error: "storage" }, 503) : reply({ error: "closed" }, 410);
  }
  await purgeDocuments();
  return reply({ ok: true });
}
