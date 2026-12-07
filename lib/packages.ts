/**
 * The public price list: one place for the pricing page, the home page,
 * the self-serve checkout, structured data and llms.txt.
 * Prices are what the customer pays (AED). Names and details live in messages under "catalog".
 */
export const PACKAGE_CODES = [
  "online-english-1m",
  "online-language-1m",
  "online-language-3m",
  "online-ielts-toefl",
  "home-foundation",
  "home-follow-up",
] as const;

export type PackageCode = (typeof PACKAGE_CODES)[number];

export type Package = {
  code: PackageCode;
  group: "online" | "home";
  /** Service page this package belongs to. */
  serviceSlug: "languages" | "test-prep" | "school-support";
  /** Value stored on the invoice's `service` column. */
  service: string;
  priceAed: number;
  /** Classes included, when the package is sold by class count. */
  classes: number | null;
  months: number;
  /** Can be bought online without talking to a consultant. */
  selfServe: boolean;
};

export const PACKAGES: Record<PackageCode, Package> = {
  "online-english-1m": { code: "online-english-1m", group: "online", serviceSlug: "languages", service: "online-tutoring", priceAed: 1200, classes: 12, months: 1, selfServe: true },
  "online-language-1m": { code: "online-language-1m", group: "online", serviceSlug: "languages", service: "online-tutoring", priceAed: 1200, classes: 12, months: 1, selfServe: true },
  "online-language-3m": { code: "online-language-3m", group: "online", serviceSlug: "languages", service: "online-tutoring", priceAed: 3000, classes: null, months: 3, selfServe: true },
  "online-ielts-toefl": { code: "online-ielts-toefl", group: "online", serviceSlug: "test-prep", service: "test-prep", priceAed: 1500, classes: 12, months: 1, selfServe: true },
  "home-foundation": { code: "home-foundation", group: "home", serviceSlug: "school-support", service: "school-support", priceAed: 1800, classes: 12, months: 1, selfServe: false },
  "home-follow-up": { code: "home-follow-up", group: "home", serviceSlug: "school-support", service: "school-support", priceAed: 2200, classes: null, months: 1, selfServe: false },
};

export const SELF_SERVE_CODES = PACKAGE_CODES.filter((c) => PACKAGES[c].selfServe) as [PackageCode, ...PackageCode[]];

export function packagesFor(serviceSlug: string) {
  return PACKAGE_CODES.map((c) => PACKAGES[c]).filter((p) => p.serviceSlug === serviceSlug);
}

/** "1,200" */
export function formatAed(n: number) {
  return n.toLocaleString("en-US");
}

export const VAT_RATE = 0.05;

export function splitVat(grossOrNet: number, pricesIncludeVat = false) {
  if (pricesIncludeVat) {
    const net = Math.round((grossOrNet / (1 + VAT_RATE)) * 100) / 100;
    const vat = Math.round((grossOrNet - net) * 100) / 100;
    return { amountAed: net, vatAed: vat, totalAed: grossOrNet };
  }
  const vat = Math.round(grossOrNet * VAT_RATE * 100) / 100;
  return {
    amountAed: grossOrNet,
    vatAed: vat,
    totalAed: Math.round((grossOrNet + vat) * 100) / 100,
  };
}

/**
 * What a published price becomes on the invoice. UAE consumer prices must be shown
 * VAT-inclusive, so the customer always pays the listed price: when VAT is on in the
 * portal (Settings → VAT, with a TRN) the VAT is carved out of it, otherwise there is no VAT line.
 */
export function publishedPriceToInvoice(priceAed: number, vatRatePct: number | null) {
  if (!vatRatePct) return { amountAed: priceAed, vatAed: 0, totalAed: priceAed };
  const net = Math.round((priceAed / (1 + vatRatePct / 100)) * 100) / 100;
  return { amountAed: net, vatAed: Math.round((priceAed - net) * 100) / 100, totalAed: priceAed };
}
