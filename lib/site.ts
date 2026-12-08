export const site = {
  name: "Seedrix Learning",
  legalName: "Seedrix LLC",
  tradingName: "Seedrix Learning, a brand of Seedrix LLC",
  licenseNo: "2648158.01",
  licenseAuthority: "Shams Free Zone, Sharjah, UAE",
  phoneDisplay: process.env.NEXT_PUBLIC_PHONE ?? "+971 56 430 2225",
  phoneTel: process.env.NEXT_PUBLIC_PHONE_TEL ?? "+971564302225",
  /** Primary line: calls and WhatsApp. */
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP ?? "971564302225",
  /** Second WhatsApp-only line (no calls). Empty string hides it. */
  whatsappSecondary: process.env.NEXT_PUBLIC_WHATSAPP_2 ?? "971544141077",
  whatsappSecondaryDisplay: process.env.NEXT_PUBLIC_WHATSAPP_2_DISPLAY ?? "+971 54 414 1077",
  email: process.env.NEXT_PUBLIC_EMAIL ?? "info@seedrix.co",
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM ?? "",
  linkedin: process.env.NEXT_PUBLIC_LINKEDIN ?? "",
} as const;

export function whatsappUrl(text?: string, line: "primary" | "secondary" = "primary") {
  const n = line === "secondary" && site.whatsappSecondary ? site.whatsappSecondary : site.whatsapp;
  const base = `https://wa.me/${n}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
