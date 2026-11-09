"use client";
import { useActionState, useState } from "react";
import { authenticate } from "@/app/actions";
import { Button } from "./ui/button";
import { useI18n } from "./i18n-provider";
import { usePwa } from "./pwa-provider";
export function LoginForm({ configured }: { configured: boolean }) {
  const { t } = useI18n();
  const { online } = usePwa();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, action, pending] = useActionState(authenticate, {
    ok: false,
    message: "",
  });
  return (
    <div className="login-card">
      <p className="eyebrow">{t("YOUR HOSPITALITY WORKSPACE")}</p>
      <h2>
        {mode === "login"
          ? t("Welcome back.")
          : t("Make room for better days.")}
      </h2>
      <p className="muted">
        {mode === "login"
          ? t("Sign in to see what’s happening at your property.")
          : t("Create your account and set up your first property.")}
      </p>
      {!configured && (
        <div className="notice">
          {" "}
          {t(
            "Supabase needs to be configured before authentication is available. Follow the README setup instructions.",
          )}{" "}
        </div>
      )}
      <form action={action}>
        <input type="hidden" name="mode" value={mode} />
        <label>
          {" "}
          {t("Email address")}{" "}
          <input
            type="email"
            autoComplete="email"
            name="email"
            required
            placeholder="you@yourproperty.com"
          />
        </label>
        <label>
          {" "}
          {t("Password")}{" "}
          <input
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            name="password"
            required
            minLength={8}
          />
        </label>
        {state.message && (
          <p role="status" className={state.ok ? "success" : "form-error"}>
            {t(state.message)}
          </p>
        )}
        <Button disabled={pending || !configured || !online} type="submit">
          {pending
            ? t("Please wait…")
            : mode === "login"
              ? t("Sign in →")
              : t("Create account →")}
        </Button>
      </form>
      <p className="auth-switch">
        {mode === "login"
          ? t("New to Staydesk?")
          : t("Already have an account?")}{" "}
        <button onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? t("Create an account") : t("Sign in")}
        </button>
      </p>
      <p className="fine-print">
        {" "}
        {t(
          "Calendar integrations are read-only. Your live listings stay under your control.",
        )}{" "}
      </p>
    </div>
  );
}
