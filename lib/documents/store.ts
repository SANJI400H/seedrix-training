import "server-only";
import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase";
import { DOCUMENT_EXT, MAX_DOCUMENT_BYTES, sniffDocument, type DocumentMime } from "./kinds";

const BUCKET = "teacher-documents";
/** How long a link to a document works, in seconds. */
const LINK_SECONDS = 60;

export type Stored = { path: string; mime: DocumentMime; size: number };
export type StoreError = "type" | "size" | "storage";

/** Put a file in the private bucket. The database record is added by the caller. */
export async function storeDocument(file: File, folder: string): Promise<Stored | { error: StoreError }> {
  if (!file.size || file.size > MAX_DOCUMENT_BYTES) return { error: "size" };
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniffDocument(bytes);
  if (!mime) return { error: "type" };
  const admin = getSupabaseAdmin();
  if (!admin) return { error: "storage" };
  const path = `${folder}/${randomUUID()}.${DOCUMENT_EXT[mime]}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: mime });
  if (error) {
    console.error("document upload", error.message);
    return { error: "storage" };
  }
  return { path, mime, size: bytes.length };
}

export async function deleteFile(path: string) {
  await getSupabaseAdmin()?.storage.from(BUCKET).remove([path]);
}

export async function documentLink(path: string): Promise<string | null> {
  const { data } = (await getSupabaseAdmin()?.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS)) ?? {};
  return data?.signedUrl ?? null;
}

/** Delete the files of replaced and removed documents, and of rejected or abandoned forms. */
export async function purgeDocuments() {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  try {
    const { data } = await admin.rpc("teacher_documents_purge");
    const paths = (data ?? []) as string[];
    if (!paths.length) return;
    const { error } = await admin.storage.from(BUCKET).remove(paths);
    if (error) throw new Error(error.message);
    await admin.rpc("teacher_documents_purge", { p_deleted: paths });
  } catch (e) {
    console.error("document purge", e instanceof Error ? e.message : "failed");
  }
}
