import { NextResponse } from "next/server";
import { documentLink } from "@/lib/documents/store";
import { requireManager } from "@/lib/portal/auth";

export const dynamic = "force-dynamic";

/** Opens one teacher document: the database checks the role and logs the view, then the browser gets a link that lasts a minute. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireManager();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse("Not found", { status: 404 });
  // a browser that only preloads the link has not opened the document
  if (/prefetch|prerender/.test(`${request.headers.get("purpose")} ${request.headers.get("sec-purpose")}`)) return new NextResponse(null, { status: 204 });
  const { data: path, error } = await supabase.rpc("teacher_document_open", { p_document: id });
  if (error || !path) return new NextResponse("Not found", { status: 404 });
  const url = await documentLink(path as string);
  if (!url) return new NextResponse("The file could not be opened. Please try again.", { status: 503 });
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
