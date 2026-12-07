export const FAMILY_SERVICE_SLUGS = [
  "languages",
  "school-support",
  "special-needs",
  "shadow-teacher",
  "test-prep",
  "online-home-tutoring",
] as const;

/** Secondary line: Seedrix finds qualified trainers for companies and for professionals. */
export const PROFESSIONAL_SERVICE_SLUGS = ["corporate-training", "career-development"] as const;

export const SERVICE_SLUGS = [...FAMILY_SERVICE_SLUGS, ...PROFESSIONAL_SERVICE_SLUGS] as const;

export type ServiceSlug = (typeof SERVICE_SLUGS)[number];

export function isServiceSlug(value: string): value is ServiceSlug {
  return (SERVICE_SLUGS as readonly string[]).includes(value);
}

export function isProfessional(slug: ServiceSlug) {
  return (PROFESSIONAL_SERVICE_SLUGS as readonly string[]).includes(slug);
}

export const CREDENTIAL_VERIFIED_SLUGS: ServiceSlug[] = [
  "special-needs",
  "shadow-teacher",
];

export const FORM_SERVICE_BY_SLUG: Record<ServiceSlug, string> = {
  languages: "languages",
  "school-support": "school-support",
  "special-needs": "special-needs",
  "shadow-teacher": "shadow-teacher",
  "test-prep": "test-prep",
  "online-home-tutoring": "online-tutoring",
  "corporate-training": "corporate-training",
  "career-development": "career-development",
};

/** English service type for structured data. */
export const SERVICE_SCHEMA_TYPE: Record<ServiceSlug, string> = {
  languages: "Language tutoring",
  "school-support": "Private tutoring",
  "special-needs": "Special educational support",
  "shadow-teacher": "Shadow teacher placement",
  "test-prep": "Test preparation tutoring",
  "online-home-tutoring": "Private tutoring",
  "corporate-training": "Corporate training",
  "career-development": "Professional development training",
};

type Card = { slug: ServiceSlug; titleKey: string; bodyKey: string };

export const OFFER_CARDS: Card[] = [
  { slug: "languages", titleKey: "languages", bodyKey: "languagesBody" },
  { slug: "school-support", titleKey: "school", bodyKey: "schoolBody" },
  { slug: "special-needs", titleKey: "special", bodyKey: "specialBody" },
  { slug: "shadow-teacher", titleKey: "shadow", bodyKey: "shadowBody" },
  { slug: "test-prep", titleKey: "testPrep", bodyKey: "testPrepBody" },
  { slug: "online-home-tutoring", titleKey: "onlineHome", bodyKey: "onlineHomeBody" },
];

export const PROFESSIONAL_CARDS: Card[] = [
  { slug: "corporate-training", titleKey: "corporate", bodyKey: "corporateBody" },
  { slug: "career-development", titleKey: "career", bodyKey: "careerBody" },
];
