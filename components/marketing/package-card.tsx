import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PACKAGES, formatAed, type PackageCode } from "@/lib/packages";

/** One priced package. All link to the enquiry form while no online payment is available. */
export async function PackageCard({ code }: { code: PackageCode; compact?: boolean }) {
  const t = await getTranslations("catalog");
  const p = PACKAGES[code];

  return (
    <div className="flex h-full flex-col rounded-[12px] bg-seedrix-white p-5 ring-1 ring-seedrix-darkest/10">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-seedrix-green">
        {p.group === "online" ? t("groupOnline") : t("groupHome")}
      </p>
      <h3 className="mt-2 font-bold text-seedrix-dark-green">{t(`${code}.name`)}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-seedrix-black/75">{t(`${code}.details`)}</p>
      <p className="mt-4 text-2xl font-bold text-seedrix-darkest">
        AED {formatAed(p.priceAed)}
        <span className="ms-1 text-sm font-normal text-seedrix-black/60">
          {p.months === 1 ? t("perMonth") : t("perMonths", { months: p.months })}
        </span>
      </p>
      <Link href={`/register?service=${p.service}`} className="mt-4 text-sm font-bold text-seedrix-green hover:text-seedrix-dark-green">
        {t("bookCall")}
      </Link>
    </div>
  );
}
