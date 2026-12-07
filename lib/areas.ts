import { EMIRATE_VALUES } from "@/lib/validation";

/** One landing page per emirate: /[locale]/tutors/[emirate]. Slugs match the form's emirate values. */
export const AREA_SLUGS = EMIRATE_VALUES;
export type AreaSlug = (typeof AREA_SLUGS)[number];

/** English place names for structured data (schema.org areaServed). */
export const AREA_SCHEMA_NAME: Record<AreaSlug, string> = {
  dubai: "Dubai",
  "abu-dhabi": "Abu Dhabi",
  sharjah: "Sharjah",
  ajman: "Ajman",
  "umm-al-quwain": "Umm Al Quwain",
  "ras-al-khaimah": "Ras Al Khaimah",
  fujairah: "Fujairah",
};

export function isAreaSlug(value: string): value is AreaSlug {
  return (AREA_SLUGS as readonly string[]).includes(value);
}
