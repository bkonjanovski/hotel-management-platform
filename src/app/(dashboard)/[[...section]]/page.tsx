import { notFound } from "next/navigation";
import { workspace } from "@/lib/data";
import { WorkspaceApp } from "@/components/workspace";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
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
        <div className="brand-mark">S</div>
        <p className="eyebrow">STAYDESK / SETUP</p>
        <h1>
          Your next chapter
          <br />
          starts here.
        </h1>
        <p>
          Connect Supabase to open your reservation workspace. No sample
          bookings or simulated integrations are loaded.
        </p>
        <ol>
          <li>Create or select your approved Supabase project.</li>
          <li>
            Apply the migration in <code>supabase/migrations</code>.
          </li>
          <li>
            Set the Supabase URL and publishable key in <code>.env.local</code>.
          </li>
          <li>Restart the app and create your account.</li>
        </ol>
        <Link className="button" href="/login">
          Continue to sign in →
        </Link>
        <p className="muted">See README.md for the complete setup guide.</p>
      </main>
    );
  return <WorkspaceApp data={data} page={page} />;
}
