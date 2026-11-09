import "server-only";
import { cookies } from "next/headers";
import { translate, type Locale } from "./messages";
export async function getI18n() {
  const locale: Locale =
    (await cookies()).get("staydesk-language")?.value === "mk" ? "mk" : "en";
  return { locale, t: (text: string) => translate(locale, text) };
}
