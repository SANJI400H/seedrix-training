/**
 * Lets the owner import a file from a short-lived signed link instead of the file picker.
 * Only our own private import buckets are accepted, so the server can't be pointed at any other address.
 */
const HOST = /^seedrix-crm-import-[a-z0-9-]{1,40}\.s3(\.ap-south-1)?\.amazonaws\.com$/;
const TIMEOUT_MS = 15_000;

export type LinkedFile = { file: File } | { error: string };

export function checkImportLink(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!HOST.test(url.hostname) || !url.searchParams.has("X-Amz-Signature")) return null;
  return url;
}

/** Errors never include the link: anyone holding it can read the file until it expires. */
export async function fetchImportLink(raw: string, maxBytes: number): Promise<LinkedFile> {
  const url = checkImportLink(raw);
  if (!url) return { error: "That link isn't from the private import storage." };
  try {
    const res = await fetch(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok || !res.body) return { error: "The link has expired or the file isn't there. Nothing was saved." };
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { error: "That file is too large (limit 900 KB)." };
      }
      chunks.push(new Uint8Array(value));
    }
    return { file: new File(chunks, decodeURIComponent(url.pathname.split("/").pop() ?? "file")) };
  } catch {
    return { error: "The file could not be fetched from the link. Nothing was saved." };
  }
}
