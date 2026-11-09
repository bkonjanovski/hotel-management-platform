"use client";
import { useI18n } from "./i18n-provider";
export function CurrencySelect({
  defaultValue = "EUR",
  value,
  onChange,
}: {
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { t } = useI18n();
  const selected = value ?? defaultValue;
  return (
    <select
      name="currency"
      aria-label={t("Currency")}
      required
      value={value}
      defaultValue={value === undefined ? defaultValue : undefined}
      onChange={(event) => onChange?.(event.target.value)}
    >
      <option value="EUR">EUR — {t("Euro")}</option>
      <option value="MKD">MKD — {t("Macedonian denar")}</option>
      {!["EUR", "MKD"].includes(selected) && (
        <option value={selected}>{selected}</option>
      )}
    </select>
  );
}
