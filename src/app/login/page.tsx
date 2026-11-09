import { configured } from "@/lib/supabase/server";
import { LoginForm } from "@/components/login-form";
import { LanguageSwitcher } from "@/components/i18n-provider";
import { getI18n } from "@/lib/i18n/server";
import { InstallButton } from "@/components/pwa-provider";
export default async function LoginPage() {
  const { t } = await getI18n();
  return (
    <main className="auth-layout">
      <div className="auth-language">
        <InstallButton />
        <LanguageSwitcher />
      </div>
      <section className="auth-story">
        <div className="wordmark">
          <span className="brand-mark">S</span>staydesk
          <span className="wordmark-dot">.</span>
        </div>
        <div>
          <p className="eyebrow">{t("LESS ADMIN. MORE HOSPITALITY.")}</p>
          <h1>
            {" "}
            {t("Every stay.")} <br /> {t("One clear view.")}{" "}
          </h1>
          <p>
            {" "}
            {t("A thoughtful workspace for independent hosts.")} <br />{" "}
            {t("Bring your rooms, reservations, and calendars together.")}{" "}
          </p>
        </div>
        <span className="auth-caption">
          {" "}
          {t("Built for the places people love to stay.")}{" "}
        </span>
      </section>
      <section className="auth-panel">
        <LoginForm configured={configured()} />
      </section>
    </main>
  );
}
