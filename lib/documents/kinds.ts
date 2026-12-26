export const DOCUMENT_KINDS = ["emirates_id", "permit", "good_conduct"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_LABEL: Record<DocumentKind, string> = { emirates_id: "Emirates ID", permit: "Teaching permit", good_conduct: "Good conduct certificate" };
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

export type DocumentMime = "application/pdf" | "image/jpeg" | "image/png";
export const DOCUMENT_EXT: Record<DocumentMime, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

/** The real type, from the first bytes. The name and type the browser sends are not trusted. */
export function sniffDocument(b: Uint8Array): DocumentMime | null {
  const at = (...x: number[]) => x.every((v, i) => b[i] === v);
  if (at(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (at(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return null;
}

/** Days until a permit runs out; negative once it has. Dates are YYYY-MM-DD. */
export const permitDaysLeft = (expires: string, today: string) => Math.round((Date.parse(expires) - Date.parse(today)) / 86_400_000);

export function permitState(expires: string | null | undefined, today: string): { tone: "bad" | "warn" | "info" | "good"; text: string } | null {
  if (!expires) return null;
  const n = permitDaysLeft(expires, today);
  if (n < 0) return { tone: "bad", text: "Permit expired" };
  const text = n === 0 ? "Permit expires today" : `Permit expires in ${n} day${n === 1 ? "" : "s"}`;
  return n <= 7 ? { tone: "bad", text } : n <= 30 ? { tone: "warn", text } : n <= 60 ? { tone: "info", text } : { tone: "good", text: "Permit valid" };
}
