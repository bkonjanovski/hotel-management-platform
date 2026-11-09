"use client";
import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { translate, type Locale } from "@/lib/i18n/messages";
const Context = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
}>({ locale: "en", setLocale: () => {} });
export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const [locale, setValue] = useState(initialLocale);
  const router = useRouter();
  function setLocale(next: Locale) {
    setValue(next);
    document.cookie = `staydesk-language=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = next;
    router.refresh();
  }
  return (
    <Context.Provider value={{ locale, setLocale }}>
      {children}
    </Context.Provider>
  );
}
export function useI18n() {
  const context = useContext(Context);
  return { ...context, t: (text: string) => translate(context.locale, text) };
}
export function LanguageSwitcher() {
  const { locale, setLocale } = useI18n();
  return (
    <label className="language-switch">
      <Languages size={16} aria-hidden="true" />
      <select
        aria-label="Language / Јазик"
        value={locale}
        onChange={(e) => setLocale(e.target.value === "mk" ? "mk" : "en")}
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="mk" lang="mk">
          Македонски
        </option>
      </select>
    </label>
  );
}
