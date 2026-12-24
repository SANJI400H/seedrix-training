export type OnboardingField = { name: string; label: string; kind: "check" | "date" | "text"; ownerOnly?: boolean };
export type OnboardingEntity = "clients" | "students" | "teachers";

export const ONBOARDING: Record<OnboardingEntity, OnboardingField[]> = {
  clients: [
    { name: "onboarding_done", label: "Onboarding form done", kind: "check" },
    { name: "terms_accepted", label: "Terms accepted", kind: "check" },
    { name: "payment_link_only", label: "Agreed to pay only by payment link or company account", kind: "check" },
    { name: "terms_accepted_on", label: "Terms accepted on", kind: "date" },
    { name: "payer_names", label: "Names on bank transfers", kind: "text" },
  ],
  students: [
    { name: "consent_signed", label: "Consent form signed", kind: "check" },
    { name: "date_of_birth", label: "Date of birth", kind: "date" },
    { name: "goal", label: "Level or goal", kind: "text" },
    { name: "learning_needs", label: "Learning needs or medical notes", kind: "text" },
    { name: "emergency_contact", label: "Emergency contact", kind: "text" },
  ],
  teachers: [
    { name: "form_received", label: "Form received", kind: "check" },
    { name: "id_checked", label: "ID checked", kind: "check" },
    { name: "qualification_checked", label: "Qualification checked", kind: "check" },
    { name: "clearance_checked", label: "Police clearance checked", kind: "check" },
    { name: "demo_passed", label: "Demo class passed", kind: "check" },
    { name: "contract_signed", label: "Contract signed", kind: "check" },
    { name: "bank_details_saved", label: "Bank details saved", kind: "check" },
    { name: "owner_approved", label: "Approved by owner", kind: "check", ownerOnly: true },
    { name: "onboarded_on", label: "Onboarded on", kind: "date" },
  ],
};

export function onboardingProgress(entity: OnboardingEntity, row: object) {
  const checks = ONBOARDING[entity].filter((f) => f.kind === "check");
  const values = row as Record<string, unknown>;
  const missing = checks.filter((f) => values[f.name] !== true).map((f) => f.label);
  return { total: checks.length, done: checks.length - missing.length, missing };
}
