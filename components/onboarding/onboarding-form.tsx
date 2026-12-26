"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { DocumentRows } from "./document-rows";
import { AGREEMENTS, ERRORS, MARKETING, SECTIONS, STUDENT_FIELDS, TEXT, type FormField } from "@/lib/onboarding/fields";
import { MAX_STUDENTS, checkForm, type FormKind } from "@/lib/onboarding/schema";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

type Values = Record<string, string | boolean | Array<Record<string, string>>>;
type Opened = { kind: FormKind; recipient: string; phone: string | null; email: string | null; state: string; review_note: string | null; data: Values; documents?: string[] };

const box = "w-full rounded-[8px] border bg-seedrix-white px-3 text-base text-seedrix-black focus-visible:border-seedrix-green";

export function OnboardingForm({ locale }: { locale: "en" | "ar" }) {
  const t = (k: keyof typeof TEXT) => TEXT[k][locale];
  const [form, setForm] = React.useState<Opened | null>(null);
  const [view, setView] = React.useState<"loading" | "form" | "done" | "closed">("loading");
  const [values, setValues] = React.useState<Values>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [failed, setFailed] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const token = React.useRef("");
  const root = React.useRef<HTMLFormElement>(null);
  const heading = React.useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    token.current = window.location.hash.slice(1);
    let live = true;
    fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.current }) })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!live) return;
        if (!r.ok) return setView(j.state === "submitted" || j.state === "accepted" ? "done" : "closed");
        const f = j as Opened;
        const agreed = Object.fromEntries(AGREEMENTS[f.kind].map((a) => [a.name, false]));
        setValues({ name: f.recipient, phone: f.phone ?? "", email: f.email ?? "", ...(f.kind !== "teacher" ? { students: [{}] } : {}), ...f.data, ...agreed, marketing_ok: false, signature: "" });
        setForm(f);
        setView("form");
      })
      .catch(() => live && setView("closed"));
    return () => {
      live = false;
    };
  }, []);

  React.useEffect(() => {
    if (view === "done") heading.current?.focus();
  }, [view]);

  if (view === "loading") return <p role="status">{t("loading")}</p>;
  if (view !== "form" || !form) {
    return (
      <div className="py-8">
        <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold text-seedrix-green outline-none">
          {t(view === "done" ? "thanksTitle" : "closedTitle")}
        </h1>
        <p className="mt-3">{t(view === "done" ? "thanks" : "closed")}</p>
        <a className="mt-6 inline-block font-bold text-seedrix-green underline" href={`https://wa.me/${site.whatsapp}`}>
          {t("whatsapp")}
        </a>
      </div>
    );
  }

  const kind = form.kind;
  const students = (values.students as Array<Record<string, string>>) ?? [];
  const set = (name: string, v: Values[string]) => setValues((old) => ({ ...old, [name]: v }));
  const setStudent = (i: number, name: string, v: string) => set("students", students.map((s, n) => (n === i ? { ...s, [name]: v } : s)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFailed(false);
    const check = checkForm(kind, values);
    if (check.errors) return showErrors(check.errors);
    setPending(true);
    try {
      const r = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.current, data: values }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        setErrors({});
        setView("done");
      } else if (r.status === 400 && j.fields) showErrors(j.fields);
      else if (r.status === 404 || r.status === 410) setView(j.state === "submitted" ? "done" : "closed");
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  function showErrors(e: Record<string, string>) {
    setErrors(e);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
  }

  const field = (f: FormField, path: string, value: string, change: (v: string) => void) => {
    const id = `f-${path}`;
    const err = errors[path] ? (ERRORS[errors[path]] ?? ERRORS.required)[locale] : null;
    const props = {
      id,
      name: path,
      value: value ?? "",
      "aria-invalid": err ? true : undefined,
      "aria-required": f.required,
      "aria-describedby": [f.hint ? `${id}-h` : "", err ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => change(e.target.value),
      className: cn(box, err ? "border-red-600" : "border-seedrix-darkest/20", f.type === "area" ? "min-h-24 py-2" : "h-11"),
      dir: f.ltr ? ("ltr" as const) : undefined,
    };
    return (
      <div key={path} className={cn("flex flex-col gap-1", f.type === "area" && "sm:col-span-2")}>
        <label htmlFor={id} className="text-sm font-bold text-seedrix-darkest">
          {f.label[locale]}
          {f.required ? <span className="ms-1 font-normal text-seedrix-black/60">({t("required")})</span> : null}
        </label>
        {f.type === "area" ? (
          <textarea {...props} />
        ) : f.type === "select" ? (
          <select {...props}>
            <option value="">{t("choose")}</option>
            {f.options?.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label[locale]}
              </option>
            ))}
          </select>
        ) : (
          <input {...props} type={f.type ?? "text"} autoComplete={f.autoComplete ?? "off"} />
        )}
        {f.hint ? (
          <span id={`${id}-h`} className="text-sm text-seedrix-black/60">
            {f.hint[locale]}
          </span>
        ) : null}
        {err ? (
          <span id={`${id}-e`} className="text-sm font-bold text-red-700">
            {err}
          </span>
        ) : null}
      </div>
    );
  };
  const section = "flex flex-col gap-4 border-t border-seedrix-darkest/15 pt-6";
  const h2 = "text-xl font-bold text-seedrix-dark-green";

  return (
    <form ref={root} onSubmit={submit} noValidate className="flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-bold text-seedrix-green">{t(kind === "client" ? "titleClient" : kind === "student" ? "titleStudent" : "titleTeacher")}</h1>
        <p className="mt-3">{t(kind === "client" ? "introClient" : kind === "student" ? "introStudent" : "introTeacher")}</p>
        <p className="mt-2 text-sm text-seedrix-black/70">{t("safety")}</p>
      </header>
      {form.review_note ? (
        <div className="rounded-[8px] border border-amber-300 bg-amber-50 px-4 py-3">
          <b>{t("changes")}</b>
          <p className="mt-1 whitespace-pre-wrap">{form.review_note}</p>
        </div>
      ) : null}

      {SECTIONS[kind].map((s) => (
        <section key={s.title.en} className={section}>
          <h2 className={h2}>{s.title[locale]}</h2>
          {s.intro ? <p className="text-sm">{s.intro[locale]}</p> : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{s.fields.map((f) => field(f, f.name, values[f.name] as string, (v) => set(f.name, v)))}</div>
        </section>
      ))}

      {kind === "teacher" ? (
        <section className={section}>
          <h2 className={h2}>{t("docs")}</h2>
          <p className="text-sm">{t("docsIntro")}</p>
          <DocumentRows token={token.current} received={form.documents ?? []} t={t} />
        </section>
      ) : null}

      {kind !== "teacher" ? (
        <>
          {students.map((s, i) => (
            <section key={i} className={section}>
              <div className="flex items-center justify-between gap-3">
                <h2 className={h2}>
                  {t("student")} {students.length > 1 ? i + 1 : ""}
                </h2>
                {students.length > 1 ? (
                  <button type="button" className="min-h-11 px-2 text-sm font-bold text-red-700 underline" onClick={() => { set("students", students.filter((_, n) => n !== i)); setErrors({}); }}>
                    {t("remove")}
                  </button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{STUDENT_FIELDS.map((f) => field(f, `students.${i}.${f.name}`, s[f.name], (v) => setStudent(i, f.name, v)))}</div>
            </section>
          ))}
          {students.length < MAX_STUDENTS ? (
            <div>
              <Button type="button" variant="outline" className="h-11" onClick={() => set("students", [...students, {}])}>
                {t("addStudent")}
              </Button>
            </div>
          ) : null}
          {field({ name: "notes", label: TEXT.notes, type: "area" }, "notes", values.notes as string, (v) => set("notes", v))}
        </>
      ) : null}

      <section className={section}>
        <h2 className={h2}>{t("agree")}</h2>
        <p className="flex flex-wrap gap-4 text-sm font-bold text-seedrix-green underline">
          <a href={`/${locale}/terms`} target="_blank" rel="noreferrer">
            {t("terms")}
          </a>
          <a href={`/${locale}/privacy`} target="_blank" rel="noreferrer">
            {t("privacy")}
          </a>
        </p>
        {AGREEMENTS[kind].map((a) => (
          <div key={a.name}>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0"
                checked={values[a.name] === true}
                aria-invalid={errors[a.name] ? true : undefined}
                aria-describedby={errors[a.name] ? `e-${a.name}` : undefined}
                onChange={(e) => set(a.name, e.target.checked)}
              />
              <span>{a.label[locale]}</span>
            </label>
            {errors[a.name] ? (
              <span id={`e-${a.name}`} className="text-sm font-bold text-red-700">
                {ERRORS.agree[locale]}
              </span>
            ) : null}
          </div>
        ))}
        {kind !== "teacher" ? (
          <label className="flex items-start gap-3 border-t border-seedrix-darkest/10 pt-4">
            <input type="checkbox" name="marketing_ok" className="mt-1 h-5 w-5 shrink-0" checked={values.marketing_ok === true} onChange={(e) => set("marketing_ok", e.target.checked)} />
            <span>{MARKETING[locale]}</span>
          </label>
        ) : null}
        {field({ name: "signature", label: TEXT.signature, required: true }, "signature", values.signature as string, (v) => set("signature", v))}
      </section>

      <div className="flex flex-col gap-3">
        <div role="alert">
          {failed ? <p className="font-bold text-red-700">{t("failed")}</p> : Object.keys(errors).length ? <p className="font-bold text-red-700">{t("fix")}</p> : null}
        </div>
        <Button type="submit" disabled={pending} className="h-12 w-full sm:w-auto sm:self-start sm:px-8">
          {pending ? t("sending") : t("send")}
        </Button>
      </div>
    </form>
  );
}
