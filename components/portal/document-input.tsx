"use client";

import { shrinkPhoto } from "@/lib/documents/shrink";

/** A file input that swaps a large photo for a smaller copy before the form is sent. */
export function DocumentInput({ name }: { name: string }) {
  return (
    <input
      type="file"
      name={name}
      required
      accept="application/pdf,image/*"
      className="text-sm"
      onChange={async (e) => {
        const input = e.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        const small = await shrinkPhoto(file);
        if (small === file || input.files?.[0] !== file) return;
        const dt = new DataTransfer();
        dt.items.add(small);
        input.files = dt.files;
      }}
    />
  );
}
