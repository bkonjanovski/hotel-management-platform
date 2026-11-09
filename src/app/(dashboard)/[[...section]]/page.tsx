import { notFound } from "next/navigation";
import { workspace } from "@/lib/data";
import { WorkspaceApp } from "@/components/workspace";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import { LanguageSwitcher } from "@/components/i18n-provider";
export const dynamic = "force-dynamic";
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  const { t } = await getI18n();
  const page = section?.[0] || "dashboard";
  if (
    (section?.length || 0) > 1 ||
    ![
      "dashboard",
      "calendar",
      "reservations",
      "properties",
      "channels",
      "settings",
    ].includes(page)
  )
    notFound();
  const data = await workspace();
  if (!data)
    return (
      <main className="setup">
        <div className="auth-language">
          <LanguageSwitcher />
        </div>
        <div className="brand-mark">S</div>
        <p className="eyebrow">{t("STAYDESK / SETUP")}</p>
        <h1>
          {" "}
          {t("Your next chapter")} <br /> {t("starts here.")}{" "}
        </h1>
        <p>
          {" "}
          {t(
            "Connect Supabase to open your reservation workspace. No sample bookings or simulated integrations are loaded.",
          )}{" "}
        </p>
        <ol>
          <li>{t("Create or select your approved Supabase project.")}</li>
          <li>
            {" "}
            {t("Apply the migration in")} <code>supabase/migrations</code>.
          </li>
          <li>
            {" "}
            {t("Set the Supabase URL and publishable key in")}{" "}
            <code>.env.local</code>.
          </li>
          <li>{t("Restart the app and create your account.")}</li>
        </ol>
        <Link className="button" href="/login">
          {" "}
          {t("Continue to sign in →")}{" "}
        </Link>
        <p className="muted">
          {t("See README.md for the complete setup guide.")}
        </p>
      </main>
    );
  return <WorkspaceApp data={data} page={page} />;
}
