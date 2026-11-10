"use client";
import { WorkspaceLink as Link } from "./workspace-navigation";
import { useRef } from "react";
import {
  Building2,
  CalendarDays,
  LayoutDashboard,
  Link2,
  ListChecks,
  LogOut,
  MoreHorizontal,
  Settings2,
  X,
} from "lucide-react";
import { useI18n } from "./i18n-provider";
import { logout } from "@/app/actions";
export function MobileNavigation({ page }: { page: string }) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = [
    { id: "dashboard", href: "/", label: "Overview", icon: LayoutDashboard },
    {
      id: "calendar",
      href: "/calendar",
      label: "Calendar",
      icon: CalendarDays,
    },
    {
      id: "reservations",
      href: "/reservations",
      label: "Reservations",
      icon: ListChecks,
    },
  ];
  return (
    <>
      <nav className="mobile-navigation" aria-label={t("Primary navigation")}>
        {tabs.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className={page === item.id ? "active" : ""}
            aria-current={page === item.id ? "page" : undefined}
          >
            <item.icon size={22} />
            <span>{t(item.label)}</span>
          </Link>
        ))}
        <button
          type="button"
          onClick={() => dialog.current?.showModal()}
          aria-haspopup="dialog"
          className={
            ["properties", "channels", "settings"].includes(page)
              ? "active"
              : ""
          }
        >
          <MoreHorizontal size={24} />
          <span>{t("More")}</span>
        </button>
      </nav>
      <dialog
        ref={dialog}
        className="modal mobile-menu"
        aria-labelledby="mobile-menu-heading"
      >
        <div className="modal-heading">
          <h2 id="mobile-menu-heading">{t("More options")}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label={t("Close dialog")}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <nav>
          {[
            {
              href: "/properties",
              label: "Properties & units",
              icon: Building2,
            },
            { href: "/channels", label: "Channel connections", icon: Link2 },
            { href: "/settings", label: "Settings", icon: Settings2 },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => dialog.current?.close()}
            >
              <item.icon size={21} />
              {t(item.label)}
            </Link>
          ))}
        </nav>
        <form action={logout}>
          <button type="submit">
            <LogOut size={21} />
            {t("Sign out")}
          </button>
        </form>
      </dialog>
    </>
  );
}
