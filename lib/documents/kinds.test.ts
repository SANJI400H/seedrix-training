import { describe, expect, it } from "vitest";
import { permitState, sniffDocument } from "./kinds";

describe("teacher documents", () => {
  it("knows a file by its first bytes only", () => {
    const b = (s: string) => new TextEncoder().encode(s);
    expect(sniffDocument(b("%PDF-1.7"))).toBe("application/pdf");
    expect(sniffDocument(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffDocument(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffDocument(b("<html><script>"))).toBeNull();
    expect(sniffDocument(new Uint8Array())).toBeNull();
  });
  it("warns 60, 30 and 7 days before a permit runs out", () => {
    const at = (d: string) => permitState(d, "2026-12-01")?.tone;
    expect([at("2027-01-31"), at("2027-01-30"), at("2026-12-31"), at("2026-12-08"), at("2026-11-30")]).toEqual(["good", "info", "warn", "bad", "bad"]);
    expect(permitState("2026-12-01", "2026-12-01")?.text).toBe("Permit expires today");
    expect(permitState(null, "2026-12-01")).toBeNull();
  });
});
