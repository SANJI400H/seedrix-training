/**
 * The master workbook: tabs, headers and how each column maps to the CRM.
 * Used by both the import and the download, so a downloaded file can be imported again.
 */
export type CellType = "text" | "ref" | "date" | "money" | "int" | "bool" | "phone" | "enum";

export type Column = {
  header: string;
  /** CRM field. No key = shown in the download, ignored by the import. */
  key?: string;
  type: CellType;
  aliases?: string[];
  /** workbook value (lower case) -> CRM value */
  values?: Record<string, string>;
  width?: number;
};

export type Tab = { tab: string; entity: Entity; idPrefix: string; required: string[]; columns: Column[] };
export type Entity =
  | "teachers" | "clients" | "students" | "leads" | "enrolments"
  | "client_payments" | "payouts" | "classes" | "questions";

const same = (...v: string[]) => Object.fromEntries(v.map((x) => [x.toLowerCase(), x]));
const DELIVERY = same("home", "online", "centre");
const SOURCES = same("website", "meta_facebook", "meta_instagram", "snapchat", "tiktok", "google", "whatsapp", "referral", "walk_in", "iEnglish", "social", "other");

export const ENROLMENT_STATUS = {
  "not started": "not_started", active: "active", paused: "paused", finished: "finished", cancelled: "cancelled", "to confirm": "unconfirmed",
} as const;
export const PAYOUT_TYPE = { teacher: "teacher", commission: "commission", refund: "refund", other: "other", "to confirm": "unconfirmed" } as const;
export const CLASS_STATUS = {
  planned: "planned", done: "done", confirmed: "confirmed", disputed: "disputed", "client cancelled": "client_cancelled", "teacher cancelled": "teacher_cancelled", "no show": "no_show",
} as const;

export const TABS: Tab[] = [
  {
    tab: "To confirm", entity: "questions", idPrefix: "Q", required: ["question"],
    columns: [
      { header: "No.", key: "external_ref", type: "ref", width: 8 },
      { header: "Topic", key: "topic", type: "text", width: 18 },
      { header: "Record", key: "record_ref", type: "text", width: 18 },
      { header: "Question", key: "question", type: "text", width: 70 },
      { header: "Amount (AED)", key: "amount", type: "money" },
      { header: "Who can answer", key: "who", type: "text", width: 22 },
      { header: "Answer", key: "answer", type: "text", width: 50 },
      { header: "Answered by", key: "answered_by", type: "text" },
      { header: "Date answered", key: "answered_on", type: "date" },
    ],
  },
  {
    tab: "Clients", entity: "clients", idPrefix: "CL", required: ["name"],
    columns: [
      { header: "Client ID", key: "external_ref", type: "ref" },
      { header: "Client name", key: "name", type: "text", width: 28 },
      { header: "Name in workbook", key: "name_ar", type: "text", width: 24 },
      { header: "Phone", key: "phone", type: "phone", width: 17 },
      { header: "WhatsApp", key: "whatsapp", type: "phone", width: 17 },
      { header: "Email", key: "email", type: "text", width: 24 },
      { header: "Emirate", key: "emirate", type: "text" },
      { header: "Area / address", key: "area", type: "text", width: 22 },
      { header: "Sales rep", key: "rep", type: "text" },
      { header: "Name on bank transfers", key: "payer_names", type: "text", width: 30 },
      { header: "Preferred language", key: "preferred_language", type: "text" },
      { header: "Source", key: "source", type: "enum", values: SOURCES },
      { header: "Onboarding form done", key: "onboarding_done", type: "bool" },
      { header: "Terms accepted", key: "terms_accepted", type: "bool" },
      { header: "Terms accepted on", key: "terms_accepted_on", type: "date" },
      { header: "Payment link only agreed", key: "payment_link_only", type: "bool" },
      { header: "Total received (AED)", type: "money" },
      { header: "Last payment", type: "date" },
      { header: "Notes", key: "notes", type: "text", width: 42 },
    ],
  },
  {
    tab: "Students", entity: "students", idPrefix: "ST", required: ["client_ref"],
    columns: [
      { header: "Student ID", key: "external_ref", type: "ref" },
      { header: "Client ID", key: "client_ref", type: "ref" },
      { header: "Client name", type: "text", width: 28 },
      { header: "Student name", key: "name", type: "text", width: 24 },
      { header: "Date of birth", key: "date_of_birth", type: "date" },
      { header: "Grade", key: "grade", type: "text" },
      { header: "School", key: "school", type: "text", width: 24 },
      { header: "Curriculum", key: "curriculum", type: "enum", values: same("american", "british", "ministry", "ib", "indian", "other") },
      { header: "Subjects", key: "subjects", type: "text", width: 26 },
      { header: "Level / goal", key: "goal", type: "text", width: 28 },
      { header: "Delivery", key: "delivery_mode", type: "enum", values: DELIVERY },
      { header: "Learning needs or medical notes", key: "learning_needs", type: "text", width: 30 },
      { header: "Emergency contact", key: "emergency_contact", type: "text", width: 22 },
      { header: "Consent form signed", key: "consent_signed", type: "bool" },
      { header: "Notes", key: "notes", type: "text", width: 34 },
    ],
  },
  {
    tab: "Teachers", entity: "teachers", idPrefix: "TE", required: ["name"],
    columns: [
      { header: "Teacher ID", key: "external_ref", type: "ref" },
      { header: "Name in workbook", key: "name_ar", type: "text", width: 20 },
      { header: "Name in English", key: "name", type: "text", width: 20 },
      { header: "Phone", key: "phone", type: "phone", width: 17 },
      { header: "Email", key: "email", type: "text", width: 24 },
      { header: "Nationality", key: "nationality", type: "text" },
      { header: "Emirate", key: "emirate", type: "text", width: 18 },
      { header: "Area as written", key: "areas", type: "text", width: 18 },
      { header: "Home or online", key: "delivery_modes", type: "text" },
      { header: "Subjects", key: "subjects", type: "text", width: 38 },
      { header: "Languages", key: "languages", type: "text" },
      { header: "Grades", key: "grade_range", type: "text" },
      { header: "Pay rate (AED)", key: "rate_aed", type: "money" },
      { header: "Pay unit", key: "pay_unit", type: "enum", values: same("hour", "class", "course") },
      { header: "Rate note", key: "rate_note", type: "text", width: 28 },
      { header: "Status", key: "status", type: "enum", values: same("onboarding", "active", "inactive") },
      { header: "Form received", key: "form_received", type: "bool" },
      { header: "ID checked", key: "id_checked", type: "bool" },
      { header: "Qualification checked", key: "qualification_checked", type: "bool" },
      { header: "Police clearance checked", key: "clearance_checked", type: "bool" },
      { header: "Demo class passed", key: "demo_passed", type: "bool" },
      { header: "Contract signed", key: "contract_signed", type: "bool" },
      { header: "Bank details saved in CRM", key: "bank_details_saved", type: "bool" },
      { header: "Onboarded on", key: "onboarded_on", type: "date" },
      { header: "Approved by owner", key: "owner_approved", type: "bool" },
      { header: "Notes", key: "notes", type: "text", width: 36 },
    ],
  },
  {
    tab: "Enrolments", entity: "enrolments", idPrefix: "EN", required: ["client_ref", "status"],
    columns: [
      { header: "Enrolment ID", key: "external_ref", type: "ref" },
      { header: "Client ID", key: "client_ref", type: "ref" },
      { header: "Client name", type: "text", width: 28 },
      { header: "Students", key: "students_label", type: "text", width: 20 },
      { header: "Sales rep", key: "rep", type: "text" },
      { header: "Teacher ID", key: "teacher_ref", type: "ref" },
      { header: "Teacher", type: "text", width: 18 },
      { header: "Course", key: "course", type: "text", width: 30 },
      { header: "Delivery", key: "delivery_mode", type: "enum", values: DELIVERY },
      { header: "Start date", key: "start_date", type: "date" },
      { header: "Classes", key: "classes", type: "int" },
      { header: "Agreed price (AED)", key: "agreed_fee", type: "money" },
      { header: "Received (AED)", type: "money" },
      { header: "Client still owes (AED)", type: "money" },
      { header: "Teacher pay due (AED)", key: "teacher_due", type: "money", aliases: ["Teacher pay agreed (AED)"] },
      { header: "Commission due (AED)", key: "commission_due", type: "money" },
      { header: "Workbook says paid (AED)", key: "workbook_paid", type: "money" },
      { header: "Status", key: "status", type: "enum", values: { ...ENROLMENT_STATUS } },
      { header: "Next payment date", key: "next_payment_date", type: "date" },
      { header: "Schedule", key: "schedule", type: "text", width: 22 },
      { header: "Notes", key: "notes", type: "text", width: 46 },
    ],
  },
  {
    tab: "Client payments", entity: "client_payments", idPrefix: "PAY", required: ["paid_on", "amount"],
    columns: [
      { header: "Payment ID", key: "external_ref", type: "ref" },
      { header: "Date", key: "paid_on", type: "date" },
      { header: "Client ID", type: "ref" },
      { header: "Client name", type: "text", width: 28 },
      { header: "Enrolment ID", key: "enrolment_ref", type: "ref" },
      { header: "Amount (AED)", key: "amount", type: "money" },
      { header: "Method", key: "method", type: "enum", values: { ...same("bank_transfer", "card", "cash", "staff"), tabby: "card", tamara: "card" } },
      { header: "Payer name", key: "payer_name", type: "text", width: 30 },
      { header: "Bank reference", key: "bank_ref", type: "ref", width: 16 },
      { header: "Match", key: "match", type: "text" },
      { header: "Notes", key: "note", type: "text", width: 46 },
    ],
  },
  {
    tab: "Payouts", entity: "payouts", idPrefix: "OUT", required: ["paid_on", "amount", "type"],
    columns: [
      { header: "Payout ID", key: "external_ref", type: "ref" },
      { header: "Date", key: "paid_on", type: "date" },
      { header: "Type", key: "type", type: "enum", values: { ...PAYOUT_TYPE } },
      { header: "Final payee", key: "payee", type: "text", width: 20 },
      { header: "Enrolment ID", key: "enrolment_ref", type: "ref" },
      { header: "Client name", type: "text", width: 28 },
      { header: "Amount (AED)", key: "amount", type: "money" },
      { header: "Sent through", key: "sent_through", type: "text" },
      { header: "Bank note", key: "note", type: "text", width: 24 },
      { header: "Bank reference", key: "bank_ref", type: "ref", width: 16 },
      { header: "Match", key: "match_label", type: "text" },
      { header: "Why it matches", key: "match_reason", type: "text", width: 50 },
      { header: "Confirmed: who received it and for which client", key: "confirmed_detail", type: "text", width: 34 },
      { header: "Confirmed by", key: "confirmed_by", type: "text" },
      { header: "Proof of transfer", key: "proof", type: "text", width: 22 },
    ],
  },
  {
    tab: "Classes", entity: "classes", idPrefix: "CLS", required: ["held_on", "enrolment_ref"],
    columns: [
      { header: "Class ID", key: "external_ref", type: "ref" },
      { header: "Date", key: "held_on", type: "date" },
      { header: "Enrolment ID", key: "enrolment_ref", type: "ref" },
      { header: "Client name", type: "text", width: 28 },
      { header: "Teacher", type: "text", width: 18 },
      { header: "Class number", key: "class_no", type: "int" },
      { header: "Students present", key: "students_present", type: "int" },
      { header: "Length (minutes)", key: "minutes", type: "int" },
      { header: "Status", key: "status", type: "enum", values: { ...CLASS_STATUS } },
      { header: "Teacher confirmed", key: "teacher_confirmed", type: "bool" },
      { header: "Client confirmed", key: "client_confirmed", type: "bool" },
      { header: "Teacher pay (AED)", key: "teacher_pay", type: "money" },
      { header: "Paid in payout ID", key: "payout_ref", type: "ref" },
      { header: "Notes", key: "notes", type: "text", width: 40 },
    ],
  },
  {
    tab: "Leads", entity: "leads", idPrefix: "LD", required: ["name"],
    columns: [
      { header: "Lead ID", key: "external_ref", type: "ref" },
      { header: "Date first contacted", key: "first_contact_on", type: "date" },
      { header: "Name", key: "name", type: "text", width: 22 },
      { header: "Phone", key: "phone", type: "phone", width: 17 },
      { header: "Email", key: "email", type: "text", width: 22 },
      { header: "Emirate", key: "emirate", type: "text" },
      { header: "Source", key: "source", type: "enum", values: SOURCES },
      { header: "Interest / notes", key: "notes", type: "text", width: 55 },
      { header: "Last action", key: "last_action", type: "text", width: 45 },
      { header: "Child grades", key: "child_grades", type: "text" },
      { header: "Stage", key: "stage", type: "enum", values: same("new", "contacted", "trial_booked", "trial_done", "enrolled", "lost") },
      { header: "Sales rep", key: "rep", type: "text" },
      { header: "Next follow-up", key: "next_follow_up", type: "date" },
      { header: "Lost reason", key: "lost_reason", type: "text", width: 20 },
    ],
  },
];
