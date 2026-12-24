import { saveOnboarding } from "@/app/admin/actions/onboarding";
import { ActionForm } from "@/components/portal/action-form";
import { Card, Field, Grid, Pill, SectionTitle, inputCls } from "@/components/portal/ui";
import { ONBOARDING, onboardingProgress, type OnboardingEntity } from "@/lib/portal/onboarding";

export function OnboardingCard({ entity, id, row, isOwner }: { entity: OnboardingEntity; id: string; row: object; isOwner: boolean }) {
  const p = onboardingProgress(entity, row);
  const v = row as Record<string, unknown>;
  const checks = ONBOARDING[entity].filter((f) => f.kind === "check");
  const rest = ONBOARDING[entity].filter((f) => f.kind !== "check");
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <SectionTitle>Onboarding</SectionTitle>
        <Pill tone={p.missing.length ? "warn" : "good"}>{p.missing.length ? `${p.done} of ${p.total} done` : "Complete"}</Pill>
      </div>
      <ActionForm action={saveOnboarding.bind(null, entity, id)} submitLabel="Save onboarding">
        <Grid cols={3}>
          {checks.map((f) => (
            <label key={f.name} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                name={f.name}
                defaultChecked={v[f.name] === true}
                disabled={f.ownerOnly && !isOwner}
                className="h-4 w-4"
              />
              {f.label}
            </label>
          ))}
        </Grid>
        <Grid>
          {rest.map((f) => (
            <Field key={f.name} label={f.label}>
              <input className={inputCls} type={f.kind} name={f.name} defaultValue={String(v[f.name] ?? "")} />
            </Field>
          ))}
        </Grid>
      </ActionForm>
    </Card>
  );
}
