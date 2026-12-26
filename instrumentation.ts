/** The site runs as one long-lived process, so its small daily jobs run inside it. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  const { daily } = await import("@/lib/jobs/permit-alerts");
  const run = () => daily().catch((e) => console.error("daily jobs", e instanceof Error ? e.message : "failed"));
  setTimeout(run, 60_000).unref();
  setInterval(run, 6 * 3_600_000).unref();
}
