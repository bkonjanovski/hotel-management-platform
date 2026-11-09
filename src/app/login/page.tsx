import { configured } from "@/lib/supabase/server";
import { LoginForm } from "@/components/login-form";
export default function LoginPage() {
  return (
    <main className="auth-layout">
      <section className="auth-story">
        <div className="wordmark">
          <span className="brand-mark">S</span>staydesk
          <span className="wordmark-dot">.</span>
        </div>
        <div>
          <p className="eyebrow">LESS ADMIN. MORE HOSPITALITY.</p>
          <h1>
            Every stay.
            <br />
            One clear view.
          </h1>
          <p>
            A thoughtful workspace for independent hosts.
            <br />
            Bring your rooms, reservations, and calendars together.
          </p>
        </div>
        <span className="auth-caption">
          Built for the places people love to stay.
        </span>
      </section>
      <section className="auth-panel">
        <LoginForm configured={configured()} />
      </section>
    </main>
  );
}
