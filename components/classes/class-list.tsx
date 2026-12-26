"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { classUsage } from "@/lib/ledger/classes";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

type Row = { id: string; held_on: string; minutes: number | null; mode: "home" | "online" | "centre" | null; status: string };
type Course = { course: string | null; package_classes: number | null; classes: Row[] };

/** The parent's page: every class of one course, with confirm and dispute. */
export function ClassList() {
  const t = useTranslations("classesPage");
  const locale = useLocale();
  const [data, setData] = React.useState<Course | null>(null);
  const [closed, setClosed] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [asking, setAsking] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ id: string; text: string; bad?: boolean } | null>(null);
  const token = React.useRef("");

  const call = React.useCallback(async (answer?: { id: string; ok: boolean; note?: string }) => {
    const r = await fetch("/api/classes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.current, answer }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 404 || r.status === 410) setClosed(true);
    if (Array.isArray(j.classes)) setData(j as Course);
    return r.ok;
  }, []);

  React.useEffect(() => {
    token.current = window.location.hash.slice(1);
    call()
      .then((ok) => {
        if (!ok) setClosed(true);
      })
      .catch(() => setClosed(true));
  }, [call]);

  async function answer(id: string, ok: boolean, note?: string) {
    setBusy(id);
    setMessage(null);
    let saved = false;
    try {
      saved = await call({ id, ok, note });
    } catch {
      /* shown below */
    }
    setBusy(null);
    if (saved) setAsking(null);
    setMessage({ id, text: t(saved ? (ok ? "confirmedDone" : "disputedDone") : "failed"), bad: !saved });
  }

  if (closed) {
    return (
      <div className="py-8">
        <h1 className="text-3xl font-bold text-seedrix-green">{t("closedTitle")}</h1>
        <p className="mt-3">{t("closed")}</p>
        <a className="mt-6 inline-block font-bold text-seedrix-green underline" href={`https://wa.me/${site.whatsapp}`}>
          {t("whatsapp")}
        </a>
      </div>
    );
  }
  if (!data) return <p role="status">{t("loading")}</p>;

  const u = classUsage(data.classes.map((c) => ({ ...c, teacher_pay: null, payout_id: null })), data.package_classes);
  const day = new Intl.DateTimeFormat(locale === "ar" ? "ar-AE-u-nu-latn" : "en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  return (
    <div>
      <h1 className="text-3xl font-bold text-seedrix-green">{t("title")}</h1>
      {data.course ? <p className="mt-1 text-lg font-bold text-seedrix-darkest">{data.course}</p> : null}
      <p className="mt-1">{u.left === null ? t("usedOnly", { used: u.used }) : t("used", { used: u.used, total: data.package_classes as number, left: Math.max(0, u.left) })}</p>
      <p className="mt-4">{t("intro")}</p>
      {!data.classes.length ? <p className="mt-6">{t("empty")}</p> : null}
      <ul className="mt-6 flex flex-col gap-3">
        {data.classes.map((c) => (
          <li key={c.id} className="rounded-[12px] border border-seedrix-darkest/15 bg-seedrix-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <b>{day.format(new Date(`${c.held_on}T00:00:00Z`))}</b>
              <span
                className={cn(
                  "text-sm font-bold",
                  c.status === "confirmed" ? "text-seedrix-dark-green" : c.status === "disputed" ? "text-red-700" : c.status === "done" ? "text-amber-800" : "text-seedrix-black/60",
                )}
              >
                {t(`status_${c.status}`)}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap gap-3 text-sm text-seedrix-black/70">
              {c.minutes ? <span>{t("minutes", { n: c.minutes })}</span> : null}
              {c.mode ? <span>{t(`mode_${c.mode}`)}</span> : null}
            </div>
            {asking === c.id ? (
              <form
                className="mt-3 flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  answer(c.id, false, String(new FormData(e.currentTarget).get("note") ?? ""));
                }}
              >
                <label className="flex flex-col gap-1 text-sm font-bold">
                  {t("what")}
                  <textarea name="note" required maxLength={500} autoFocus className="min-h-20 rounded-[8px] border border-seedrix-darkest/20 px-3 py-2 text-base font-normal" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={busy !== null} className="h-11">
                    {busy === c.id ? t("saving") : t("send")}
                  </Button>
                  <Button type="button" variant="outline" className="h-11" onClick={() => setAsking(null)}>
                    {t("cancel")}
                  </Button>
                </div>
              </form>
            ) : c.status === "done" || c.status === "disputed" ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" disabled={busy !== null} className="h-11" onClick={() => answer(c.id, true)}>
                  {busy === c.id ? t("saving") : t("confirm")}
                </Button>
                {c.status === "done" ? (
                  <Button type="button" variant="outline" disabled={busy !== null} className="h-11" onClick={() => setAsking(c.id)}>
                    {t("dispute")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {message?.id === c.id ? (
              <p role="status" className={cn("mt-2 text-sm font-bold", message.bad ? "text-red-700" : "text-seedrix-dark-green")}>
                {message.text}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-seedrix-black/60">{t("private")}</p>
    </div>
  );
}
