"use client";
import { useI18n } from "@/components/i18n-provider";
export default function Loading() {
  const { t } = useI18n();
  return (
    <main className="setup" aria-busy="true">
      <div className="brand-mark">S</div>
      <h2>{t("Opening your workspace…")}</h2>
    </main>
  );
}
