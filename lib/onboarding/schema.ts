import { z } from "zod";
import { toE164 } from "@/lib/leads/phone";

/** Change this whenever the declarations below or the site's terms change. */
export const TERMS_VERSION = "2026-12-24";
export const MAX_STUDENTS = 6;
export const EMIRATES = ["Dubai", "Sharjah", "Ajman", "Abu Dhabi", "Al Ain", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"] as const;

const clean = (v: unknown) => (typeof v === "string" ? v.trim() || undefined : (v ?? undefined));
const opt = (max = 300) => z.preprocess(clean, z.string().max(max).optional());
const req = (max = 200) => z.preprocess(clean, z.string({ required_error: "required" }).max(max));
const phone = z.preprocess(clean, z.string({ required_error: "required" }).max(40).transform((v, ctx) => {
  const e = toE164(v);
  if (!e) ctx.addIssue({ code: "custom", message: "phone" });
  return e ?? v;
}));
const optPhone = z.preprocess(clean, z.union([z.undefined(), z.string().max(40).transform((v, ctx) => {
  const e = toE164(v);
  if (!e) ctx.addIssue({ code: "custom", message: "phone" });
  return e ?? v;
})]));
const email = z.preprocess(clean, z.string().max(200).email("email").optional());
const mustAgree = z.literal(true, { errorMap: () => ({ message: "agree" }) });
const pick = <T extends readonly [string, ...string[]]>(v: T) => z.preprocess(clean, z.enum(v, { errorMap: () => ({ message: "choose" }) }));

/** IBAN checksum (ISO 13616). */
export function validIban(raw: string) {
  const s = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (s.startsWith("AE") && s.length !== 23)) return false;
  let r = 0;
  for (const ch of s.slice(4) + s.slice(0, 4)) for (const d of parseInt(ch, 36).toString()) r = (r * 10 + Number(d)) % 97;
  return r === 1;
}

function birthDate(v: string) {
  const t = Date.parse(v + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v && v >= "1930-01-01" && t < Date.now();
}

const student = z.object({
  name: req(120),
  date_of_birth: z.preprocess(clean, z.string().refine(birthDate, "date").optional()),
  grade: req(60),
  school: opt(160),
  curriculum: z.preprocess(clean, z.enum(["american", "british", "ministry", "ib", "indian", "other"], { errorMap: () => ({ message: "choose" }) }).optional()),
  subjects: req(300),
  goal: opt(500),
  delivery_mode: pick(["home", "online", "centre"]),
  schedule: opt(300),
  learning_needs: opt(1000),
});

export const clientFormSchema = z.object({
  name: req(120),
  phone,
  whatsapp: optPhone,
  email,
  preferred_language: pick(["Arabic", "English"]),
  emirate: pick(EMIRATES),
  area: opt(160),
  address: opt(300),
  payer_names: req(300),
  emergency_contact: req(200),
  students: z.array(student).min(1).max(MAX_STUDENTS),
  notes: opt(1000),
  agree_terms: mustAgree,
  agree_payment: mustAgree,
  agree_guardian: mustAgree,
  signature: req(120),
});

export const teacherFormSchema = z.object({
  name: req(120),
  phone,
  email: z.preprocess(clean, z.string({ required_error: "required" }).max(200).email("email")),
  nationality: req(80),
  emirate: z.preprocess(clean, z.string({ required_error: "required" }).max(80)),
  areas: opt(300),
  delivery_modes: pick(["Home", "Online", "Home and online"]),
  subjects: req(300),
  curricula: opt(200),
  grade_range: req(120),
  languages: req(160),
  availability: req(400),
  qualifications: req(600),
  experience: req(1000),
  permit: opt(300),
  references: opt(500),
  expected_rate: req(120),
  bio: opt(1000),
  bank_name: opt(120),
  iban: z.preprocess((v) => { const c = clean(v); return typeof c === "string" ? c.replace(/\s+/g, "").toUpperCase() : c; }, z.string().max(40).refine(validIban, "iban").optional()),
  agree_true: mustAgree,
  agree_checks: mustAgree,
  agree_payment: mustAgree,
  signature: req(120),
});

export type FormKind = "client" | "teacher";
export type ClientForm = z.infer<typeof clientFormSchema>;
export type TeacherForm = z.infer<typeof teacherFormSchema>;

/** Errors as {"students.0.name": "required"} for the form to show next to each field. */
export function checkForm(kind: FormKind, input: unknown): { data?: Record<string, unknown>; errors?: Record<string, string> } {
  const r = (kind === "client" ? clientFormSchema : teacherFormSchema).safeParse(input);
  if (r.success) return { data: JSON.parse(JSON.stringify(r.data)) };
  const errors: Record<string, string> = {};
  for (const i of r.error.issues) {
    const k = i.path.join(".");
    const known = ["required", "phone", "email", "agree", "choose", "iban", "date"].includes(i.message);
    errors[k] ??= known ? i.message : i.code === "too_big" ? "long" : "required";
  }
  return { errors };
}
