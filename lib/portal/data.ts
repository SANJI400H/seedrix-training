import "server-only";
import type { DocumentRow, ViewRow } from "@/components/portal/documents-card";
import type { SupabaseClient } from "@supabase/supabase-js";
import { todayDubai } from "@/lib/ledger/dates";
import { rateOn, ruleOn, type ClassType, type PayRule, type PriceItem, type TeacherRate } from "@/lib/ledger/pay-rules";
import type {
  Approval,
  ClassLog,
  Enrolment,
  RecordQuestion,
  Client,
  Invoice,
  TeacherPublic,
  BankLine,
  BankMatch,
  ClientPayment,
  Lead,
  OutsideReport,
  Payout,
  Settings,
  Staff,
  Student,
  Teacher,
} from "./types";

const PAGE = 1000; // Supabase's default max rows per request

/** Read every row of a table, paging past the 1000-row API cap. */
export async function fetchAll<T>(
  supabase: SupabaseClient,
  table: string,
  opts: { select?: string; order?: string; ascending?: boolean } = {},
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select(opts.select ?? "*");
    if (opts.order) q = q.order(opts.order, { ascending: opts.ascending ?? false });
    q = q.order("id", { ascending: true });
    const { data, error } = await q.range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export const DEFAULT_SETTINGS: Settings = {
  sales_pct: 80,
  vat_enabled: false,
  vat_rate: 5,
  company_phone: "",
  company_email: "",
  round_robin_enabled: false,
  round_robin_staff_ids: [],
  notify_new_leads: true,
  company_name: "Seedrix LLC",
  trade_name: "Seedrix Learning",
  address: "Shams Free Zone, Sharjah, UAE",
  license_no: "2648158.01",
  bank_name: "Wio Bank",
  iban: "",
  trn: "",
  invoice_footer: "",
};

export async function loadSettings(supabase: SupabaseClient): Promise<Settings> {
  const { data } = await supabase.from("settings").select("*").maybeSingle();
  return {
    ...DEFAULT_SETTINGS,
    ...((data as Partial<Settings>) ?? {}),
    sales_pct: Number(data?.sales_pct ?? 80),
    vat_rate: Number(data?.vat_rate ?? 5),
    round_robin_staff_ids: (data?.round_robin_staff_ids as string[] | null) ?? [],
  };
}

function numify<T>(rows: T[], keys: string[]): T[] {
  for (const r of rows as Array<Record<string, unknown>>) {
    for (const k of keys) if (r[k] !== null && r[k] !== undefined) r[k] = Number(r[k]);
  }
  return rows;
}

export const loadStaff = (s: SupabaseClient) => fetchAll<Staff>(s, "staff", { order: "full_name", ascending: true });
/** Safe teacher directory (every role). */
/** The current documents of one teacher or form, and who opened them. */
export async function loadDocuments(s: SupabaseClient, by: { teacher_id: string } | { form_id: string }) {
  const { data } = await s.from("teacher_documents").select("id, kind, mime, size_bytes, created_at, created_by").match(by).is("removed_at", null);
  const docs = (data ?? []) as DocumentRow[];
  const { data: v } = docs.length ? await s.from("teacher_document_views").select("document_id, viewed_by, viewed_at").in("document_id", docs.map((d) => d.id)).order("viewed_at", { ascending: false }).limit(200) : { data: [] };
  return { docs, views: (v ?? []) as ViewRow[] };
}

export const loadTeachers = (s: SupabaseClient) => fetchAll<TeacherPublic>(s, "teachers_public", { order: "name", ascending: true });
/** Full teacher rows incl. pay/bank/contact — owner/admin only (RLS returns nothing for sales). */
export const loadTeachersFull = async (s: SupabaseClient) =>
  numify(await fetchAll<Teacher>(s, "teachers", { order: "name", ascending: true }), ["rate_aed", "rating"]);
export const loadLeads = (s: SupabaseClient) => fetchAll<Lead>(s, "leads", { order: "last_inbound_at" });
export const loadClients = (s: SupabaseClient) => fetchAll<Client>(s, "clients", { order: "name", ascending: true });
export const loadInvoices = async (s: SupabaseClient) =>
  numify(await fetchAll<Invoice>(s, "invoices", { order: "created_at" }), ["amount_aed", "vat_aed", "total_aed", "amount_paid", "vat_rate"]);
export const loadStudents = async (s: SupabaseClient) =>
  numify(await fetchAll<Student>(s, "students", { order: "name", ascending: true }), ["agreed_fee", "next_payment_amount"]);
const PAYMENT_NUMBERS = [
    "amount",
    "teacher_share",
    "sales_pct",
    "commission",
    "academy",
    "vat_rate",
    "vat_amount",
    "fee_actual",
    "fee_amount",
    "commission_reversed",
    "commission_fixed",
  ];
export const numifyPayment = (p: ClientPayment) => numify([{ ...p }], PAYMENT_NUMBERS)[0];
export const loadPayments = async (s: SupabaseClient) => numify(await fetchAll<ClientPayment>(s, "client_payments", { order: "paid_on" }), PAYMENT_NUMBERS);
export const loadPayouts = async (s: SupabaseClient) =>
  numify(await fetchAll<Payout>(s, "payouts", { order: "paid_on" }), ["amount"]);
/** Owner only: row level security returns nothing for anyone else. */
export const loadOutsideReports = async (s: SupabaseClient) =>
  numify(await fetchAll<OutsideReport>(s, "outside_payment_reports", { order: "paid_on" }), ["amount"]);
export const loadMatches = async (s: SupabaseClient) =>
  numify(await fetchAll<BankMatch>(s, "bank_matches", { order: "matched_at" }), ["matched_amount", "manual_amount"]);
export const loadBankLines = async (s: SupabaseClient) =>
  numify(await fetchAll<BankLine>(s, "bank_lines", { order: "booked_on" }), ["amount", "balance"]);

export const loadEnrolments = async (s: SupabaseClient) =>
  numify(await fetchAll<Enrolment>(s, "enrolments", { order: "external_ref" }), ["agreed_fee", "teacher_due", "commission_due", "workbook_paid"]);
export const loadClasses = async (s: SupabaseClient) =>
  numify(await fetchAll<ClassLog>(s, "classes", { order: "held_on" }), ["teacher_pay"]);
export const loadQuestions = async (s: SupabaseClient) =>
  numify(await fetchAll<RecordQuestion>(s, "record_questions", { order: "external_ref", ascending: true }), ["amount"]);

export const loadPayRules = async (s: SupabaseClient) =>
  numify(await fetchAll<PayRule>(s, "pay_rules", { order: "starts_on" }), ["new_pct", "renewal_pct", "card_fee_pct", "card_fee_fixed"]);
/** Owner and admins only: row level security returns nothing for sales. */
export const loadTeacherRates = async (s: SupabaseClient) =>
  numify(await fetchAll<TeacherRate>(s, "teacher_rates", { order: "starts_on" }), ["rate_aed"]);
export const loadPriceList = async (s: SupabaseClient) =>
  numify(await fetchAll<PriceItem>(s, "price_list", { order: "sort", ascending: true }), ["price_aed"]);
export type TeacherStep = { teacher_id: string; students: number; step: number };
export async function loadTeacherSteps(s: SupabaseClient, date: string): Promise<TeacherStep[]> {
  const { data, error } = await s.rpc("teacher_steps", { p_date: date });
  if (error) throw new Error(`teacher_steps: ${error.message}`);
  return (data ?? []) as TeacherStep[];
}

/** Owner and admins only: what this teacher earns for one class of this type on a date. */
export async function loadClassRate(s: SupabaseClient, teacherId: string, classType: string, date: string): Promise<number | null> {
  const [rates, steps] = await Promise.all([loadTeacherRates(s), loadTeacherSteps(s, date)]);
  return rateOn(rates, classType as ClassType, steps.find((x) => x.teacher_id === teacherId)?.step ?? 1, date);
}

/** Owner and admins only: what the enrolment form needs to suggest pay and show Seedrix's share. */
export async function loadPricing(s: SupabaseClient) {
  const today = todayDubai();
  const [prices, rates, rules, steps, settings] = await Promise.all([loadPriceList(s), loadTeacherRates(s), loadPayRules(s), loadTeacherSteps(s, today), loadSettings(s)]);
  return { prices, rates, rule: ruleOn(rules, today), steps, vatRate: settings.vat_enabled && settings.trn ? settings.vat_rate : 0, today };
}

/** Owner and admins only. */
export const loadApprovals = (s: SupabaseClient) => fetchAll<Approval>(s, "approvals", { order: "created_at" });

/** Everything the money screens need, in one go. */
export async function loadLedger(supabase: SupabaseClient) {
  const [settings, staff, teachers, students, payments, payouts, matches] = await Promise.all([
    loadSettings(supabase),
    loadStaff(supabase),
    loadTeachers(supabase),
    loadStudents(supabase),
    loadPayments(supabase),
    loadPayouts(supabase),
    loadMatches(supabase),
  ]);
  return { settings, staff, teachers, students, payments, payouts, matches };
}

export type Ledger = Awaited<ReturnType<typeof loadLedger>>;

export function byId<T extends { id: string }>(rows: T[]) {
  return new Map(rows.map((r) => [r.id, r]));
}

/** Map auth user id -> staff full name (for "who did it"). */
export function staffByUser(staff: Staff[]) {
  return new Map(staff.filter((s) => s.user_id).map((s) => [s.user_id as string, s.full_name]));
}
