import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb } from "../testing/fake-db";

const h = vi.hoisted(() => ({ db: null as unknown, role: "owner" }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));
vi.mock("@/lib/portal/auth", () => {
  const ctx = () => ({ supabase: h.db, me: { role: h.role, staff: { id: "rep-1" } } });
  const manager = (r: string) => r === "owner" || r === "admin";
  const need = (ok: boolean) => {
    if (!ok) throw new Error("redirect /admin?denied=1");
    return ctx();
  };
  return {
    isManager: manager,
    requireStaff: async () => ctx(),
    requireManager: async () => need(manager(h.role)),
    requireOwner: async () => need(h.role === "owner"),
  };
});

const STUDENT = "22222222-2222-4222-8222-222222222222";
const PAY = "33333333-3333-4333-8333-333333333333";
const STAFF = "44444444-4444-4444-8444-444444444444";
let db: ReturnType<typeof fakeDb>;
const online = { id: PAY, student_id: STUDENT, amount: 1000, paid_on: "2026-12-01", method: "card", void: false, teacher_share: 0, teacher_share_pending: true, sales_pct: 80 };

beforeEach(() => {
  h.role = "owner";
  db = fakeDb({ students: [{ id: STUDENT, agreed_fee: 5000 }], client_payments: [], payouts: [], bank_matches: [], outside_payment_reports: [] });
  h.db = db;
});

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};
const payment = (o: Record<string, string> = {}) => form({ paid_on: "2026-12-01", student_id: STUDENT, amount: "1000", method: "bank_transfer", teacher_share: "300", ...o });
const payout = (o: Record<string, string> = {}) => form({ paid_on: "2026-12-01", type: "commission", payee: "Rep", amount: "100", method: "bank_transfer", client_payment_id: PAY, ...o });

describe("saving a client payment", () => {
  it.each(["owner", "admin", "sales"])("refuses cash and personal accounts sent directly by %s", async (role) => {
    h.role = role;
    const { savePayment } = await import("@/app/admin/actions/payments");
    expect((await savePayment(null, {}, payment({ method: "cash" }))).error).toMatch(/not allowed/);
    expect((await savePayment(null, {}, payment({ method: "staff", received_by_staff_id: STAFF }))).error).toMatch(/not allowed/);
    expect(db.tables.client_payments).toHaveLength(0);
  });
  it("saves a bank transfer", async () => {
    const { savePayment } = await import("@/app/admin/actions/payments");
    await expect(savePayment(null, {}, payment())).rejects.toThrow("redirect /admin/payments/");
    expect(db.tables.client_payments[0]).toMatchObject({ method: "bank_transfer", teacher_share: 300, teacher_share_pending: false });
  });
  it("still lets an old cash entry be corrected, but nothing be turned into cash", async () => {
    const { savePayment } = await import("@/app/admin/actions/payments");
    db.tables.client_payments.push({ ...online, method: "cash", teacher_share_pending: false });
    await expect(savePayment(PAY, {}, payment({ method: "cash", note: "typo" }))).rejects.toThrow("redirect");
    expect(db.tables.client_payments[0].note).toBe("typo");
    db.tables.client_payments[0].method = "card";
    expect((await savePayment(PAY, {}, payment({ method: "cash" }))).error).toMatch(/not allowed/);
  });
  it("does not let a rep enter the missing teacher share", async () => {
    h.role = "sales";
    const { savePayment, confirmTeacherShare } = await import("@/app/admin/actions/payments");
    db.tables.client_payments.push({ ...online });
    await expect(savePayment(PAY, {}, payment({ method: "card", teacher_share: "0", note: "x" }))).rejects.toThrow("redirect /admin/payments/");
    expect(db.tables.client_payments[0]).toMatchObject({ note: "x", teacher_share_pending: true });
    await expect(confirmTeacherShare(PAY, {}, form({ teacher_share: "0" }))).rejects.toThrow("denied");
  });
});

describe("commission on online payments", () => {
  it("cannot be paid while the teacher share is missing", async () => {
    const { savePayout } = await import("@/app/admin/actions/payouts");
    db.tables.client_payments.push({ ...online });
    expect((await savePayout(null, {}, payout({ confirm: "1" }))).error).toMatch(/teacher share/);
    expect(db.tables.payouts).toHaveLength(0);
  });
  it("is released when a manager confirms the share, and zero needs a second yes", async () => {
    const { confirmTeacherShare } = await import("@/app/admin/actions/payments");
    db.tables.client_payments.push({ ...online });
    expect((await confirmTeacherShare(PAY, {}, form({}))).error).toBeTruthy();
    expect((await confirmTeacherShare(PAY, {}, form({ teacher_share: "1001" }))).error).toMatch(/more than/);
    expect((await confirmTeacherShare(PAY, {}, form({ teacher_share: "0" }))).confirm).toHaveLength(1);
    expect(db.tables.client_payments[0].teacher_share_pending).toBe(true);
    expect((await confirmTeacherShare(PAY, {}, form({ teacher_share: "300" }))).ok).toBe(true);
    expect(db.tables.client_payments[0]).toMatchObject({ teacher_share: 300, teacher_share_pending: false });
  });
});

describe("payouts", () => {
  it.each(["cash", "staff", "card"])("refuses %s", async (method) => {
    const { savePayout } = await import("@/app/admin/actions/payouts");
    expect((await savePayout(null, {}, payout({ method, confirm: "1" }))).error).toMatch(/bank transfer/);
    expect(db.tables.payouts).toHaveLength(0);
  });
});

describe("money paid outside the company", () => {
  const report = (o: Record<string, string> = {}) => form({ paid_on: "2026-12-01", student_id: STUDENT, amount: "500", how: "cash", note: "Parent told me", ...o });
  it("is the owner's alone and needs a note", async () => {
    const { reportOutsidePayment } = await import("@/app/admin/actions/outside");
    h.role = "admin";
    await expect(reportOutsidePayment({}, report())).rejects.toThrow("denied");
    h.role = "owner";
    expect((await reportOutsidePayment({}, report({ note: "  " }))).fieldErrors?.note).toBeTruthy();
    expect(db.tables.outside_payment_reports).toHaveLength(0);
  });
  it("is never recorded as a payment", async () => {
    const { reportOutsidePayment } = await import("@/app/admin/actions/outside");
    expect((await reportOutsidePayment({}, report())).ok).toBe(true);
    expect(db.tables.outside_payment_reports).toHaveLength(1);
    expect(db.tables.client_payments).toHaveLength(0);
  });
});
