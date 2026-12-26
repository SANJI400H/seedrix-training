import ar from "@/messages/ar.json";
import en from "@/messages/en.json";

/** The secret stays after the #, so it never reaches server logs, analytics or other sites. */
export const classUrl = (origin: string, locale: "en" | "ar", token: string) => `${origin}/${locale}/classes#${token}`;

export const classMessage = (locale: "en" | "ar", url: string) => (locale === "ar" ? ar : en).classesPage.message.replace("{url}", url);
