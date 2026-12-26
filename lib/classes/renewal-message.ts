import ar from "@/messages/ar.json";
import en from "@/messages/en.json";

/** The WhatsApp text staff can send when a package is nearly used. */
export function renewalMessage(locale: "en" | "ar", used: number, total: number | null) {
  const t = (locale === "ar" ? ar : en).renewal;
  return total ? t.message.replace("{used}", String(used)).replace("{total}", String(total)) : t.finished;
}
