"use client";
import { useI18n } from "@/components/i18n-provider";
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useI18n();
  return (
    <main className="setup">
      <h1>{t("We couldn’t load this workspace.")}</h1>
      <p>
        {" "}
        {t(
          "Check your database connection and that all migrations have been applied, then try again.",
        )}{" "}
      </p>
      <button className="button" onClick={reset}>
        {" "}
        {t("Try again")}{" "}
      </button>
    </main>
  );
}
