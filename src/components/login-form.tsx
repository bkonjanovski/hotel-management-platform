"use client";
import { useActionState, useState } from "react";
import { authenticate } from "@/app/actions";
import { Button } from "./ui/button";
export function LoginForm({ configured }: { configured: boolean }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, action, pending] = useActionState(authenticate, {
    ok: false,
    message: "",
  });
  return (
    <div className="login-card">
      <p className="eyebrow">YOUR HOSPITALITY WORKSPACE</p>
      <h2>
        {mode === "login" ? "Welcome back." : "Make room for better days."}
      </h2>
      <p className="muted">
        {mode === "login"
          ? "Sign in to see what’s happening at your property."
          : "Create your account and set up your first property."}
      </p>
      {!configured && (
        <div className="notice">
          Supabase needs to be configured before authentication is available.
          Follow the README setup instructions.
        </div>
      )}
      <form action={action}>
        <input type="hidden" name="mode" value={mode} />
        <label>
          Email address
          <input
            type="email"
            autoComplete="email"
            name="email"
            required
            placeholder="you@yourproperty.com"
          />
        </label>
        <label>
          Password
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
            {state.message}
          </p>
        )}
        <Button disabled={pending || !configured} type="submit">
          {pending
            ? "Please wait…"
            : mode === "login"
              ? "Sign in →"
              : "Create account →"}
        </Button>
      </form>
      <p className="auth-switch">
        {mode === "login" ? "New to Staydesk?" : "Already have an account?"}{" "}
        <button onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "Create an account" : "Sign in"}
        </button>
      </p>
      <p className="fine-print">
        Calendar integrations are read-only. Your live listings stay under your
        control.
      </p>
    </div>
  );
}
