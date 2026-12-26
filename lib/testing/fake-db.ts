/**
 * A tiny in-memory stand-in for the Supabase client, for unit tests only. It copies the two
 * database behaviours the payment code relies on: one ledger entry per online order (unique
 * bank_ref) and a bill's paid/partial status following its payments. The real rules are
 * tested against Postgres in supabase/tests/rls_roles.sql.
 */
type Row = Record<string, unknown>;
type Result = { data: unknown; error: { code?: string; message: string } | null };

export function fakeDb(tables: Record<string, Row[]>) {
  let n = 0;
  const rows = (t: string) => (tables[t] ??= []);

  function insert(table: string, input: Row): Result {
    if (table === "client_payments") {
      if (input.bank_ref && rows(table).some((r) => r.bank_ref === input.bank_ref)) {
        return { data: null, error: { code: "23505", message: "duplicate" } };
      }
      const inv = rows("invoices").find((i) => i.id === input.invoice_id);
      if (inv) {
        inv.amount_paid = Number(inv.amount_paid ?? 0) + Number(input.amount);
        inv.status = Number(inv.amount_paid) >= Number(inv.total_aed) ? "paid" : "partial";
      }
    }
    const row = { id: `${table}-${++n}`, ...input };
    rows(table).push(row);
    return { data: [row], error: null };
  }

  function query(table: string) {
    const filters: ((r: Row) => boolean)[] = [];
    let op: "select" | "insert" | "update" = "select";
    let payload: Row = {};
    const run = (): Result => {
      if (op === "insert") return insert(table, payload);
      const hit = rows(table).filter((r) => filters.every((f) => f(r)));
      if (op === "update") hit.forEach((r) => Object.assign(r, payload));
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const one = (strict: boolean): Result => {
      const r = run();
      const first = (r.data as Row[] | null)?.[0] ?? null;
      return { data: first, error: r.error ?? (strict && !first ? { message: "no rows" } : null) };
    };
    const q = {
      select: () => q,
      insert: (v: Row) => ((op = "insert"), (payload = v), q),
      update: (v: Row) => ((op = "update"), (payload = v), q),
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      limit: () => q,
      order: () => q,
      single: async () => one(true),
      maybeSingle: async () => one(false),
      then: (ok: (r: Result) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, fail),
    };
    return q;
  }

  /** Same effect as the database function; its own rules are tested in supabase/tests/website_payments.sql. */
  async function rpc(name: string, args: Row = {}): Promise<Result> {
    if (name !== "settle_website_invoice") return { data: "SRX-2026-000099", error: null };
    const inv = rows("invoices").find((i) => i.id === args.p_invoice);
    if (!inv || inv.kind || rows("client_payments").some((p) => p.bank_ref === args.p_ref)) return { data: null, error: null };
    Object.assign(inv, { kind: "bill", student_id: "student-web", client_id: "client-web" });
    const r = insert("client_payments", { invoice_id: inv.id, amount: args.p_amount, method: args.p_method, bank_ref: args.p_ref, teacher_share_pending: true });
    return { data: (r.data as Row[])[0].id, error: null };
  }

  return { tables, from: query, rpc };
}
