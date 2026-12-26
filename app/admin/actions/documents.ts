"use server";

import { revalidatePath } from "next/cache";
import { DOCUMENT_KINDS } from "@/lib/documents/kinds";
import { deleteFile, purgeDocuments, storeDocument } from "@/lib/documents/store";
import type { ActionState } from "@/lib/portal/action-state";
import { requireManager } from "@/lib/portal/auth";
import { dbError } from "@/lib/portal/forms";

export async function addTeacherDocument(teacherId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const { supabase } = await requireManager();
  const kind = DOCUMENT_KINDS.find((k) => k === fd.get("kind"));
  const file = fd.get("file");
  if (!kind || !(file instanceof File) || !file.size) return { error: "Choose the document and a file." };
  const stored = await storeDocument(file, "teachers");
  if ("error" in stored)
    return { error: { type: "Use a PDF, JPG or PNG file.", size: "Keep the file under 4 MB.", storage: "The file could not be stored. Is the teacher-documents bucket there?" }[stored.error] };
  const { error } = await supabase.rpc("teacher_document_add", { p_teacher: teacherId, p_kind: kind, p_path: stored.path, p_mime: stored.mime, p_size: stored.size });
  if (error) {
    await deleteFile(stored.path);
    return dbError(error);
  }
  await purgeDocuments();
  revalidatePath(`/admin/teachers/${teacherId}`);
  return { ok: true, message: "Document saved." };
}

export async function removeTeacherDocument(teacherId: string, id: string): Promise<ActionState> {
  const { supabase } = await requireManager();
  const { error } = await supabase.rpc("teacher_document_remove", { p_document: id });
  if (error) return dbError(error);
  await purgeDocuments();
  revalidatePath(`/admin/teachers/${teacherId}`);
  return { ok: true, message: "Document deleted." };
}
