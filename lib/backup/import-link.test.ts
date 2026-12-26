import { afterEach, describe, expect, it, vi } from "vitest";
import { checkImportLink, fetchImportLink } from "./import-link";

const GOOD = "https://seedrix-crm-import-test.s3.ap-south-1.amazonaws.com/book.xlsx?X-Amz-Signature=abc";

describe("import link", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("accepts only signed links to the import buckets", () => {
    expect(checkImportLink(` ${GOOD} `)?.pathname).toBe("/book.xlsx");
    for (const bad of [
      "",
      "book.xlsx",
      GOOD.replace("https", "http"),
      GOOD.replace("?X-Amz-Signature=abc", ""),
      GOOD.replace(".com/", ".com:8443/"),
      GOOD.replace("https://", "https://user:pw@"),
      GOOD.replace("seedrix-crm-import-test", "other-bucket"),
      GOOD.replace(".amazonaws.com", ".amazonaws.com.example.com"),
      "https://169.254.169.254/latest/meta-data?X-Amz-Signature=abc",
      "https://example.com/#seedrix-crm-import-test.s3.amazonaws.com?X-Amz-Signature=abc",
    ])
      expect(checkImportLink(bad), bad).toBeNull();
  });

  it("does not fetch a refused link", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await fetchImportLink("https://example.com/a.csv", 10)).toHaveProperty("error");
    expect(f).not.toHaveBeenCalled();
  });

  it("returns the file, refusing redirects", async () => {
    const f = vi.fn(async () => new Response("a,b"));
    vi.stubGlobal("fetch", f);
    const r = await fetchImportLink(GOOD, 10);
    if (!("file" in r)) throw new Error(r.error);
    expect(r.file.name).toBe("book.xlsx");
    expect(await r.file.text()).toBe("a,b");
    expect(f).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "error", cache: "no-store" }));
  });

  it("stops on oversized, expired and failed downloads without showing the link", async () => {
    for (const reply of [async () => new Response("too long"), async () => new Response("no", { status: 403 }), async () => Promise.reject(new Error(GOOD))]) {
      vi.stubGlobal("fetch", vi.fn(reply));
      const r = await fetchImportLink(GOOD, 4);
      expect(r).toHaveProperty("error");
      expect(JSON.stringify(r)).not.toContain("Signature");
    }
  });
});
