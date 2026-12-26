import { describe, expect, it } from "vitest";
import { AGREEMENTS, SECTIONS, STUDENT_FIELDS, formUrl, inviteText } from "./fields";
import { checkForm, clientFormSchema, isAdult, studentFormSchema, teacherFormSchema, validIban } from "./schema";
import { formState } from "./status";

const client = {
  submitter_role: "guardian",
  name: "Test Parent", phone: "0501234567", preferred_language: "English", emirate: "Dubai", payer_names: "Test Parent", emergency_contact: "Aunt 050",
  students: [{ name: "Test Child", grade: "4", subjects: "Maths", delivery_mode: "home", date_of_birth: "2017-02-03" }],
  agree_terms: true, agree_payment: true, agree_guardian: true, marketing_ok: false, signature: "Test Parent",
};
const teacher = {
  name: "Test Teacher", phone: "+201001234567", email: "t@example.com", nationality: "Egyptian", emirate: "Egypt", delivery_modes: "Online", subjects: "Maths",
  grade_range: "1-6", languages: "Arabic", availability: "Evenings", qualifications: "BSc", experience: "5 years", expected_rate: "50",
  agree_true: true, agree_checks: true, agree_payment: true, signature: "Test Teacher",
};

describe("onboarding forms", () => {
  it("accepts complete forms and tidies phones", () => {
    expect(checkForm("client", client).data).toMatchObject({ phone: "+971501234567" });
    expect(checkForm("teacher", teacher).errors).toBeUndefined();
  });
  it("names the exact field that is missing", () => {
    const e = checkForm("client", { ...client, phone: "12", agree_payment: false, students: [{ ...client.students[0], name: " ", date_of_birth: "2017-02-31" }] }).errors;
    expect(e).toEqual({ phone: "phone", agree_payment: "agree", "students.0.name": "required", "students.0.date_of_birth": "date" });
  });
  it("ignores fields the form does not have", () => {
    expect(checkForm("teacher", { ...teacher, owner_approved: true, status: "active" }).data).not.toHaveProperty("owner_approved");
  });
  it("needs a parent or guardian for anyone under 18", () => {
    const kid = client.students[0];
    const as = (students: object[]) => checkForm("client", { ...client, submitter_role: "learner", students }).errors;
    expect(as([kid])).toEqual({ submitter_role: "guardian" });
    expect(as([{ ...kid, date_of_birth: "" }])).toEqual({ "students.0.date_of_birth": "adult" });
    expect(as([{ ...kid, date_of_birth: "1990-01-01" }, kid])).toEqual({ submitter_role: "guardian" });
    expect(as([{ ...kid, date_of_birth: "1990-01-01" }])).toBeUndefined();
    expect(checkForm("client", { ...client, submitter_role: "" }).errors).toEqual({ submitter_role: "choose" });
    // midnight in Dubai is 20:00 UTC
    expect(isAdult("2008-12-26", new Date("2026-12-25T21:00:00Z"))).toBe(true);
    expect(isAdult("2008-12-26", new Date("2026-12-25T19:00:00Z"))).toBe(false);
  });
  it("never assumes consent to marketing", () => {
    expect(checkForm("client", { ...client, marketing_ok: undefined }).data?.marketing_ok).toBe(false);
    expect(checkForm("client", { ...client, marketing_ok: "yes" }).data?.marketing_ok).toBe(false);
    expect(checkForm("client", { ...client, marketing_ok: true }).data?.marketing_ok).toBe(true);
  });
  it("checks the IBAN and strips spaces", () => {
    expect(validIban("AE07 0331 2345 6789 0123 456")).toBe(true);
    expect(validIban("AE07 0331 2345 6789 0123 457")).toBe(false);
    expect(checkForm("teacher", { ...teacher, iban: "AE07 0331 2345 6789 0123 456" }).data?.iban).toBe("AE070331234567890123456");
    expect(checkForm("teacher", { ...teacher, iban: "123" }).errors).toEqual({ iban: "iban" });
  });
  it("shows a field for everything the schema asks, in both languages", () => {
    const names = (k: "client" | "teacher" | "student") => [...SECTIONS[k].flatMap((s) => s.fields.map((f) => f.name)), ...AGREEMENTS[k].map((a) => a.name), "signature"].sort();
    expect(names("teacher")).toEqual(Object.keys(teacherFormSchema.shape).sort());
    expect([...names("student"), "students", "notes", "marketing_ok"].sort()).toEqual(Object.keys(studentFormSchema.shape).sort());
    expect([...names("client"), "students", "notes", "marketing_ok"].sort()).toEqual(Object.keys(clientFormSchema.shape).sort());
    expect(STUDENT_FIELDS.map((f) => f.name).sort()).toEqual(Object.keys(clientFormSchema.shape.students.element.shape).sort());
    for (const f of [...SECTIONS.client, ...SECTIONS.teacher, ...SECTIONS.student].flatMap((s) => s.fields)) expect(f.label.ar).toMatch(/[؀-ۿ]/);
  });
  it("keeps the secret after the # and shows expired links", () => {
    const u = formUrl("https://example.com", "ar", "abc");
    expect(new URL(u).pathname).toBe("/ar/onboarding");
    expect(new URL(u).hash).toBe("#abc");
    expect(inviteText("client", "en", "Test", u)).toContain(u);
    expect(formState({ status: "sent", expires_at: "2020-01-01T00:00:00Z" })).toBe("expired");
    expect(formState({ status: "submitted", expires_at: "2020-01-01T00:00:00Z" })).toBe("submitted");
  });
});
