"use client";
import {
  WorkspaceLink as Link,
  WorkspaceNavigationProvider,
  useWorkspaceNavigation,
} from "./workspace-navigation";
import { InstallButton, usePwa } from "./pwa-provider";
import { MobileNavigation } from "./mobile-navigation";
import { useI18n, LanguageSwitcher } from "./i18n-provider";
import { CurrencySelect } from "./currency-select";
import { statusLabels } from "@/lib/i18n/messages";
import { enGB, mk } from "date-fns/locale";
import { useCallback, useRef, useState, useTransition } from "react";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  parseISO,
  startOfMonth,
} from "date-fns";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BedDouble,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Globe2,
  LayoutDashboard,
  Link2,
  ListChecks,
  LogOut,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Users,
  X,
  AlertTriangle,
  Check,
  Search,
  Ban,
} from "lucide-react";
import { Button } from "./ui/button";
import type {
  Connection,
  Property,
  Reservation,
  Unit,
  Workspace,
} from "@/types/domain";
import { blocksAvailability, todayInZone } from "@/lib/reservations/rules";
import {
  cancelReservation,
  logout,
  removeBlock,
  rotateFeed,
  saveBlock,
  saveConnection,
  saveProfile,
  saveProperty,
  saveReservation,
  saveUnit,
  syncConnection,
  updateConnection,
  type ActionResult,
} from "@/app/actions";

const nav = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "calendar", label: "Reservation calendar", icon: CalendarDays },
  { id: "reservations", label: "Reservations", icon: ListChecks },
  { id: "properties", label: "Properties & units", icon: Building2 },
  { id: "channels", label: "Channel connections", icon: Link2 },
];
const sourceLabel = (s: string) =>
  s === "booking_com" ? "Booking.com" : s === "airbnb" ? "Airbnb" : "Direct";

type Modal =
  | { kind: "property"; value?: Property }
  | { kind: "unit"; value?: Unit }
  | { kind: "reservation"; value?: Reservation }
  | { kind: "block" }
  | { kind: "connection"; value?: Connection }
  | { kind: "feed"; unit: Unit }
  | null;
type Mutation = (form: FormData) => Promise<ActionResult>;

function ActionForm({
  action,
  children,
  onSuccess,
  submit = "Save changes",
  confirmation,
}: {
  action: Mutation;
  children: React.ReactNode;
  onSuccess?: (r: ActionResult) => void;
  submit?: string;
  confirmation?: string;
}) {
  const { t } = useI18n();
  const { online } = usePwa();

  const [result, setResult] = useState<ActionResult>();
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        if (confirmation && !window.confirm(t(confirmation)))
          event.preventDefault();
      }}
      action={(form) =>
        start(async () => {
          try {
            const r = await action(form);
            setResult(r);
            if (r.ok) onSuccess?.(r);
          } catch {
            setResult({
              ok: false,
              message: "The request failed. Please try again.",
            });
          }
        })
      }
    >
      {children}
      {!online && (
        <p className="form-error" role="status">
          {t(
            "You're offline. Connect to view current availability. Changes cannot be saved offline.",
          )}
        </p>
      )}
      {result?.message && (
        <div className={result.ok ? "success" : "form-error"} role="status">
          {t(result.message)}
        </div>
      )}
      {result?.feedUrl && (
        <label>
          {" "}
          {t("Private feed URL")}{" "}
          <input
            readOnly
            value={result.feedUrl}
            onFocus={(e) => e.target.select()}
          />
          <small>
            {" "}
            {t(
              "Treat this URL as a password. It contains no guest details.",
            )}{" "}
          </small>
        </label>
      )}
      <Button type="submit" disabled={pending || !online}>
        {pending ? t("Working…") : t(submit)}
      </Button>
    </form>
  );
}
function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  const { t } = useI18n();

  return (
    <div className="empty">
      <BedDouble size={30} />
      <h3>{t(title)}</h3>
      <p>{t(description)}</p>
      {action}
    </div>
  );
}

export function WorkspaceApp({
  data,
  page: initialPage,
}: {
  data: Workspace;
  page: string;
}) {
  const {
    page,
    navigate,
    refreshing,
    refreshError,
    retry,
    data: snapshot,
  } = useWorkspaceNavigation(data, initialPage);
  return (
    <WorkspaceNavigationProvider value={navigate}>
      <WorkspaceView
        data={snapshot}
        page={page}
        refreshing={refreshing}
        refreshError={refreshError}
        retry={retry}
      />
    </WorkspaceNavigationProvider>
  );
}

function WorkspaceView({
  data,
  page,
  refreshing,
  refreshError,
  retry,
}: {
  data: Workspace;
  page: string;
  refreshing: boolean;
  refreshError: boolean;
  retry: () => void;
}) {
  const { t, locale } = useI18n();
  const dateLocale = locale === "mk" ? mk : enGB;
  const sourceName = (value: string) => t(sourceLabel(value));
  const dateLabel = (value: string) =>
    format(parseISO(value), "dd MMM yyyy", { locale: dateLocale });

  const [property, setProperty] = useState("all");
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [calendarDate, setCalendarDate] = useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [period, setPeriod] = useState<"week" | "month">("week");
  const dialog = useRef<HTMLDialogElement>(null);
  const [now] = useState(() => Date.now());
  const open = useCallback((next: Modal) => {
    setModal(next);
    dialog.current?.showModal();
  }, []);
  const close = () => {
    dialog.current?.close();
    setModal(null);
  };
  const saved = (r: ActionResult) => {
    setToast(r.message);
    close();
  };
  const properties = data.properties.filter(
    (p) => property === "all" || p.id === property,
  );
  const ids = new Set(properties.map((p) => p.id));
  const units = data.units.filter((u) => ids.has(u.property_id));
  const reservations = data.reservations.filter((r) => ids.has(r.property_id));
  const blocks = data.blocks.filter((b) => ids.has(b.property_id));
  const connections = data.connections.filter((c) => ids.has(c.property_id));
  const conflicts = data.conflicts.filter((c) => ids.has(c.property_id));
  const unitName = (id: string) =>
    data.units.find((u) => u.id === id)?.name || t("Unit");
  const propertyName = (id: string) =>
    data.properties.find((p) => p.id === id)?.name || t("Property");
  const todayFor = (propertyId: string) =>
    todayInZone(
      data.properties.find((p) => p.id === propertyId)?.timezone || "UTC",
    );
  const active = reservations.filter((r) => blocksAvailability(r.status));
  const arrivals = active.filter((r) => r.check_in === todayFor(r.property_id));
  const departures = active.filter(
    (r) => r.check_out === todayFor(r.property_id),
  );
  const occupied = new Set(
    active
      .filter(
        (r) =>
          r.check_in <= todayFor(r.property_id) &&
          r.check_out > todayFor(r.property_id),
      )
      .map((r) => r.unit_id),
  );
  const warnings = connections.filter(
    (c) =>
      c.sync_enabled &&
      (c.sync_status !== "success" ||
        !c.last_synced_at ||
        now - Date.parse(c.last_synced_at) > 86400000),
  );
  const upcoming = active.filter((r) => r.check_out > todayFor(r.property_id));
  const filtered = reservations.filter(
    (r) =>
      (source === "all" || r.source === source) &&
      (status === "all" || r.status === status) &&
      (!from || r.check_out > from) &&
      (!to || r.check_in <= to) &&
      `${r.guest_name || "external calendar block"} ${unitName(r.unit_id)}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );

  function reservationRows(items: Reservation[]) {
    return (
      <>
        <div className="table-scroll reservation-table">
          <table>
            <thead>
              <tr>
                <th>{t("Guest / calendar event")}</th>
                <th>{t("Unit")}</th>
                <th>{t("Check-in")}</th>
                <th>{t("Check-out")}</th>
                <th>{t("Source")}</th>
                <th>{t("Status")}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>
                    <button
                      className="text-button strong"
                      onClick={() => open({ kind: "reservation", value: r })}
                    >
                      {r.guest_name || t("External calendar block")}
                    </button>
                    <span className="table-sub">
                      {propertyName(r.property_id)}
                    </span>
                  </td>
                  <td>{unitName(r.unit_id)}</td>
                  <td>{dateLabel(r.check_in)}</td>
                  <td>{dateLabel(r.check_out)}</td>
                  <td>
                    <span className={`source ${r.source}`}>
                      {sourceName(r.source)}
                    </span>
                  </td>
                  <td>
                    <span className={`status ${r.status}`}>
                      {t(statusLabels[r.status] || r.status)}
                    </span>
                  </td>
                  <td>
                    <button
                      className="icon-button"
                      aria-label={t("View reservation")}
                      onClick={() => open({ kind: "reservation", value: r })}
                    >
                      <ArrowUpRight size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="reservation-cards">
          {items.map((r) => (
            <button
              key={r.id}
              className="reservation-card"
              aria-label={`${t("View reservation")}: ${r.guest_name || t("External calendar block")}`}
              onClick={() => open({ kind: "reservation", value: r })}
            >
              <span className="reservation-card-heading">
                <strong>{r.guest_name || t("External calendar block")}</strong>
                <span className={`source ${r.source}`}>
                  {sourceName(r.source)}
                </span>
              </span>
              <span className="reservation-card-unit">
                {unitName(r.unit_id)} · {propertyName(r.property_id)}
              </span>
              <span className="reservation-card-dates">
                <span>
                  <small>{t("Check-in")}</small>
                  {dateLabel(r.check_in)}
                </span>
                <span>
                  <small>{t("Check-out")}</small>
                  {dateLabel(r.check_out)}
                </span>
              </span>
              <span className={`status ${r.status}`}>
                {t(statusLabels[r.status] || r.status)}
              </span>
            </button>
          ))}
        </div>
      </>
    );
  }

  function calendar() {
    const start =
      period === "month"
        ? startOfMonth(parseISO(calendarDate))
        : parseISO(calendarDate);
    const days =
      period === "month"
        ? differenceInCalendarDays(addMonths(start, 1), start)
        : 7;
    const dates = Array.from({ length: days }, (_, i) => addDays(start, i));
    const end = format(addDays(start, days), "yyyy-MM-dd");
    const startString = format(start, "yyyy-MM-dd");
    return (
      <section className="panel calendar-panel">
        <div className="panel-heading">
          <div>
            <h2>{format(start, "MMMM yyyy", { locale: dateLocale })}</h2>
            <p>
              {units.filter((u) => u.active).length}{" "}
              {t("active units · check-out dates are available")}{" "}
            </p>
          </div>
          <div className="toolbar">
            <div className="segmented">
              <button
                className={period === "week" ? "selected" : ""}
                onClick={() => setPeriod("week")}
              >
                {" "}
                {t("Week")}{" "}
              </button>
              <button
                className={period === "month" ? "selected" : ""}
                onClick={() => setPeriod("month")}
              >
                {" "}
                {t("Month")}{" "}
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCalendarDate(format(new Date(), "yyyy-MM-dd"))}
            >
              {" "}
              {t("Today")}{" "}
            </Button>
            <button
              className="icon-button"
              aria-label={t("Previous period")}
              onClick={() =>
                setCalendarDate(
                  format(
                    period === "month"
                      ? addMonths(start, -1)
                      : addDays(start, -7),
                    "yyyy-MM-dd",
                  ),
                )
              }
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="icon-button"
              aria-label={t("Next period")}
              onClick={() =>
                setCalendarDate(
                  format(
                    period === "month"
                      ? addMonths(start, 1)
                      : addDays(start, 7),
                    "yyyy-MM-dd",
                  ),
                )
              }
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="calendar-scroll">
          <div
            className="calendar-grid"
            style={{
              minWidth: `calc(var(--unit-column, 180px) + ${days * 80}px)`,
            }}
          >
            <div
              className="calendar-row calendar-head"
              style={{
                gridTemplateColumns: `var(--unit-column, 180px) repeat(${days},minmax(80px,1fr))`,
              }}
            >
              <div className="unit-cell">{t("UNITS / DATES")}</div>
              {dates.map((d) => (
                <div
                  key={d.toISOString()}
                  className={
                    format(d, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd")
                      ? "today"
                      : ""
                  }
                >
                  <small>{format(d, "EEE", { locale: dateLocale })}</small>
                  <strong>{format(d, "dd")}</strong>
                </div>
              ))}
            </div>
            {units
              .filter((u) => u.active)
              .map((unit) => {
                const stays = reservations.filter(
                  (r) =>
                    r.unit_id === unit.id &&
                    blocksAvailability(r.status) &&
                    r.check_in < end &&
                    r.check_out > startString,
                );
                const manual = blocks.filter(
                  (b) =>
                    b.unit_id === unit.id &&
                    b.start_date < end &&
                    b.end_date > startString,
                );
                const laneEnds: string[] = [];
                const bars = [
                  ...stays.map((r) => ({
                    id: r.id,
                    start: r.check_in,
                    end: r.check_out,
                    label:
                      r.guest_name ||
                      `${sourceName(r.source)} · ${t("Unavailable")}`,
                    source: r.source,
                    r,
                  })),
                  ...manual.map((b) => ({
                    id: b.id,
                    start: b.start_date,
                    end: b.end_date,
                    label: b.reason || t("Manual block"),
                    source: "manual",
                    r: undefined,
                  })),
                ]
                  .sort((a, b) => a.start.localeCompare(b.start))
                  .map((item) => {
                    let lane = laneEnds.findIndex((end) => end <= item.start);
                    if (lane < 0) lane = laneEnds.length;
                    laneEnds[lane] = item.end;
                    return { ...item, lane };
                  });
                return (
                  <div
                    className="calendar-unit"
                    key={unit.id}
                    style={{
                      minHeight: Math.max(86, laneEnds.length * 35 + 20),
                    }}
                  >
                    <div className="calendar-unit-label">
                      <strong>{unit.name}</strong>
                      <small>{propertyName(unit.property_id)}</small>
                    </div>
                    <div
                      className="calendar-track"
                      style={{
                        gridTemplateColumns: `repeat(${days},minmax(80px,1fr))`,
                        minHeight: Math.max(86, laneEnds.length * 35 + 20),
                      }}
                    >
                      {dates.map((d) => {
                        const day = format(d, "yyyy-MM-dd");
                        const unavailable =
                          stays.some(
                            (r) => r.check_in <= day && r.check_out > day,
                          ) ||
                          manual.some(
                            (b) => b.start_date <= day && b.end_date > day,
                          );
                        return (
                          <div
                            className={`day-cell ${day === todayFor(unit.property_id) ? "today" : ""}`}
                            key={day}
                            aria-label={`${unit.name}, ${day}: ${unavailable ? t("Unavailable") : t("Available")}`}
                          />
                        );
                      })}
                      {bars.map((item) => {
                        const first = Math.max(
                          0,
                          differenceInCalendarDays(parseISO(item.start), start),
                        );
                        const last = Math.min(
                          days,
                          differenceInCalendarDays(parseISO(item.end), start),
                        );
                        const conflict = conflicts.some(
                          (c) =>
                            c.reservation_id === item.id ||
                            c.other_id === item.id,
                        );
                        return (
                          <button
                            key={item.id}
                            className={`calendar-bar ${item.source} ${conflict ? "conflicted" : ""}`}
                            style={{
                              left: `calc(${(first / days) * 100}% + 4px)`,
                              width: `calc(${((last - first) / days) * 100}% - 8px)`,
                              top: item.lane * 35 + 12,
                            }}
                            onClick={() =>
                              item.r
                                ? open({ kind: "reservation", value: item.r })
                                : setToast(
                                    `${item.label}: ${dateLabel(item.start)} – ${dateLabel(item.end)}`,
                                  )
                            }
                            title={`${item.label}, ${dateLabel(item.start)} – ${dateLabel(item.end)}${conflict ? t(" · Conflict") : ""}`}
                          >
                            {conflict && <AlertTriangle size={12} />}{" "}
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
        <div className="calendar-footer">
          <div className="legend">
            <span>
              <i className="direct" /> {t("Direct")}{" "}
            </span>
            <span>
              <i className="airbnb" />
              Airbnb
            </span>
            <span>
              <i className="booking_com" />
              Booking.com
            </span>
            <span>
              <i className="manual" /> {t("Manual block")}{" "}
            </span>
          </div>
          <span className="muted">
            {t("Pending reservations hold availability")}
          </span>
        </div>
        {!units.some((u) => u.active) && (
          <Empty
            title={t("A place for every stay")}
            description="Add your first physical unit to start using the calendar."
            action={
              <Button onClick={() => open({ kind: "unit" })}>
                {t("Add unit")}
              </Button>
            }
          />
        )}
      </section>
    );
  }

  const titles: Record<string, [string, string]> = {
    dashboard: [
      t("Your property, at a glance."),
      t("A little clarity for a busy day. Here’s what’s happening."),
    ],
    calendar: [
      t("Every stay. One clear view."),
      t(
        "Your physical units and availability across every connected calendar.",
      ),
    ],
    reservations: [
      t("Reservations"),
      t("Keep track of arrivals, departures, and the stays in between."),
    ],
    properties: [
      t("Properties & units"),
      t("A home for every independently bookable room or rental."),
    ],
    channels: [
      t("Your channels, connected."),
      t("Import unavailable dates from your existing listing calendars."),
    ],
    settings: [
      t("Workspace settings"),
      t("Make Staydesk feel at home in your operation."),
    ],
  };
  return (
    <div className="app-shell" aria-busy={refreshing}>
      <aside className="sidebar">
        <Link href="/" className="wordmark">
          <span className="brand-mark">S</span>staydesk
          <span className="wordmark-dot">.</span>
        </Link>
        <div className="workspace-label">
          <span className="workspace-avatar">
            {data.displayName.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <strong>{t("Your workspace")}</strong>
            <small>
              {data.properties.length}{" "}
              {t(data.properties.length === 1 ? "property" : "properties")}
            </small>
          </div>
        </div>
        <p className="nav-label">{t("WORKSPACE")}</p>
        <nav>
          {nav.map((n) => (
            <Link
              key={n.id}
              href={n.id === "dashboard" ? "/" : `/${n.id}`}
              className={page === n.id ? "active" : ""}
            >
              <n.icon size={19} />
              {t(n.label)}
              {n.id === "channels" && warnings.length > 0 && (
                <span className="nav-count">{warnings.length}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="read-only-card">
            <ShieldCheck size={19} />
            <strong>{t("Your listings, protected.")}</strong>
            <p>
              {t("Channel imports are read-only. You’re always in control.")}
            </p>
          </div>
          <Link
            className={page === "settings" ? "active" : ""}
            href="/settings"
          >
            <Settings2 size={18} /> {t("Settings")}{" "}
          </Link>
          <a
            href="https://www.airbnb.com/help/article/99"
            target="_blank"
            rel="noreferrer"
          >
            <CircleHelp size={18} /> {t("Calendar help")}{" "}
            <ArrowUpRight size={14} />
          </a>
          <form action={logout}>
            <button className="sidebar-logout">
              <LogOut size={17} /> {t("Sign out")}{" "}
            </button>
          </form>
          <div className="profile">
            <span className="workspace-avatar">
              {data.displayName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{data.displayName}</strong>
              <small>{t("Property owner")}</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <Link className="mobile-wordmark" href="/" aria-label="Staydesk">
            <span className="brand-mark">S</span>
            <span className="mobile-brand-name">staydesk.</span>
          </Link>
          <span className="breadcrumb-trail">
            {" "}
            {t("Workspace")} <span className="breadcrumb">/</span>{" "}
            <strong>
              {t(nav.find((n) => n.id === page)?.label || "Settings")}
            </strong>
          </span>
          <div className="topbar-right">
            <span className="live-dot" /> {t("Read-only channel imports")}{" "}
            <span className="top-date">
              {format(new Date(), "EEE, dd MMM yyyy", { locale: dateLocale })}
            </span>
          </div>
          <InstallButton />
          <LanguageSwitcher />
        </header>
        <main className="main-content">
          {refreshError && (
            <div className="notice" role="status">
              <span>
                {t(
                  "Showing last loaded data. Check your connection to refresh.",
                )}
              </span>
              <Button variant="outline" size="sm" onClick={retry}>
                {t("Try again")}
              </Button>
            </div>
          )}
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {page === "dashboard"
                  ? t("WELCOME TO YOUR WORKSPACE")
                  : "STAYDESK / " +
                    t(
                      nav.find((n) => n.id === page)?.label || "Settings",
                    ).toLocaleUpperCase()}
              </p>
              <h1>{titles[page][0]}</h1>
              <p>{titles[page][1]}</p>
            </div>
            <Button
              disabled={!data.units.some((u) => u.active)}
              onClick={() => open({ kind: "reservation" })}
            >
              <Plus size={17} /> {t("New reservation")}{" "}
            </Button>
          </div>
          {toast && (
            <div role="status" className="toast">
              <Check size={17} />
              {t(toast)}
              <button
                aria-label={t("Dismiss notification")}
                onClick={() => setToast("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          <div className="page-filters">
            <label className="property-filter">
              <Building2 size={16} />
              <select
                aria-label={t("Filter by property")}
                value={property}
                onChange={(e) => setProperty(e.target.value)}
              >
                <option value="all">{t("All properties")}</option>
                {data.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="muted">
              {units.filter((u) => u.active).length} {t("active units across")}{" "}
              {properties.length}{" "}
              {t(properties.length === 1 ? "property" : "properties")}
            </span>
          </div>
          {data.properties.length === 0 && (
            <section className="onboarding">
              <div>
                <p className="eyebrow">{t("LET’S GET YOU SETTLED")}</p>
                <h2>{t("A clearer calendar starts with your property.")}</h2>
                <p>
                  {" "}
                  {t(
                    "1. Create a property → 2. Add physical units → 3. Connect calendars → 4. Import dates",
                  )}{" "}
                </p>
              </div>
              <Button onClick={() => open({ kind: "property" })}>
                <Plus size={16} /> {t("Create first property")}{" "}
              </Button>
            </section>
          )}
          {conflicts.length > 0 && (
            <div className="notice danger">
              <AlertTriangle size={20} />
              <div>
                <strong>
                  {conflicts.length} {t("availability")}{" "}
                  {conflicts.length === 1
                    ? t("conflict needs")
                    : t("conflicts need")}{" "}
                  {t("attention")}{" "}
                </strong>
                <p>
                  {" "}
                  {t(
                    "Overlapping external events are preserved. Review the calendar and resolve bookings with the original platforms.",
                  )}{" "}
                </p>
                <ul>
                  {conflicts.slice(0, 8).map((c, i) => (
                    <li key={i}>
                      {unitName(c.unit_id)}:{" "}
                      <button
                        className="text-button"
                        onClick={() => {
                          const r = data.reservations.find(
                            (r) => r.id === c.reservation_id,
                          );
                          if (r) open({ kind: "reservation", value: r });
                        }}
                      >
                        {" "}
                        {t("Review overlapping")}{" "}
                        {t(statusLabels[c.kind] || c.kind)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {page === "dashboard" && (
            <>
              <div className="stats-grid">
                {[
                  {
                    label: t("Occupied units today"),
                    value: occupied.size,
                    detail: `${t("of")} ${units.filter((u) => u.active).length} ${t("active units · includes blocks")}`,
                    icon: BedDouble,
                  },
                  {
                    label: t("Arrivals today"),
                    value: arrivals.length,
                    detail: t("Check-ins and external blocks"),
                    icon: ArrowDownLeft,
                  },
                  {
                    label: t("Departures today"),
                    value: departures.length,
                    detail: t("Check-outs and released dates"),
                    icon: ArrowUpRight,
                  },
                  {
                    label: t("Upcoming stays & blocks"),
                    value: upcoming.length,
                    detail: `${properties.length} ${t("properties")} · ${units.length} ${t("total units")}`,
                    icon: CalendarDays,
                  },
                ].map((s) => (
                  <section className="stat-card" key={s.label}>
                    <div>
                      <span>{s.label}</span>
                      <s.icon size={19} />
                    </div>
                    <strong>{s.value.toString().padStart(2, "0")}</strong>
                    <p>{s.detail}</p>
                  </section>
                ))}
              </div>
              <div className="dashboard-columns">
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>{t("Coming up next")}</h2>
                      <p>
                        {t("Your upcoming reservations and calendar blocks")}
                      </p>
                    </div>
                    <Link href="/reservations" className="text-link">
                      {" "}
                      {t("View all")} <ArrowUpRight size={15} />
                    </Link>
                  </div>
                  {upcoming.length ? (
                    reservationRows(upcoming.slice(0, 5))
                  ) : (
                    <Empty
                      title={t("Ready for your next guest")}
                      description="Create a direct reservation or import a channel calendar to see upcoming stays."
                    />
                  )}
                </section>
                <section className="panel channel-summary">
                  <div className="panel-heading">
                    <div>
                      <h2>{t("Channel health")}</h2>
                      <p>{t("A quick check on your connections")}</p>
                    </div>
                    <Globe2 size={20} />
                  </div>
                  {["airbnb", "booking_com"].map((channel) => {
                    const matches = connections.filter(
                      (c) => c.channel === channel,
                    );
                    return (
                      <div className="channel-health" key={channel}>
                        <span className={`channel-logo ${channel}`}>
                          {channel === "airbnb" ? "A" : "B."}
                        </span>
                        <div>
                          <strong>{sourceName(channel)}</strong>
                          <small>
                            {matches.length} {t("connected")}{" "}
                            {t(matches.length === 1 ? "listing" : "listings")}
                          </small>
                        </div>
                        <span
                          className={`status ${matches.length && matches.every((c) => c.sync_status === "success") ? "confirmed" : "pending"}`}
                        >
                          {matches.length
                            ? t("Review status")
                            : t("Not connected")}
                        </span>
                      </div>
                    );
                  })}
                  <div className="channel-note">
                    <Clock3 size={15} />
                    <span>
                      {" "}
                      {t(
                        "Calendar feeds update when you run a sync. Changes are not real-time.",
                      )}{" "}
                    </span>
                  </div>
                  <Link className="text-link" href="/channels">
                    {" "}
                    {t("Manage connections")} <ArrowUpRight size={15} />
                  </Link>
                </section>
              </div>
              {warnings.length > 0 && (
                <div className="notice">
                  <RefreshCw size={19} />
                  <div>
                    <strong>
                      {warnings.length} {t("connections need a refresh")}{" "}
                    </strong>
                    <p>
                      {" "}
                      {t(
                        "A calendar has not synced yet, failed, or was last synced over 24 hours ago.",
                      )}{" "}
                      <Link href="/channels">{t("Review connections →")}</Link>
                    </p>
                  </div>
                </div>
              )}
              <div className="section-title">
                <div>
                  <h2>{t("Your reservation calendar")}</h2>
                  <p>{t("A clear view of the days ahead.")}</p>
                </div>
                <Link className="text-link" href="/calendar">
                  {" "}
                  {t("Open calendar")} <ArrowUpRight size={15} />
                </Link>
              </div>
              {calendar()}
              <section className="source-totals">
                {["direct", "airbnb", "booking_com"].map((s) => (
                  <div key={s}>
                    <span className={`source ${s}`}>{sourceName(s)}</span>
                    <strong>
                      {active.filter((r) => r.source === s).length}
                    </strong>
                    <span className="muted">{t("active stays / blocks")}</span>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "calendar" && (
            <>
              <div className="section-title">
                <span className="muted">
                  {" "}
                  {t(
                    "Blank cells are available. Colored blocks are unavailable.",
                  )}{" "}
                </span>
                <Button
                  variant="outline"
                  disabled={!data.units.some((u) => u.active)}
                  onClick={() => open({ kind: "block" })}
                >
                  <Ban size={16} /> {t("Block dates")}{" "}
                </Button>
              </div>
              {calendar()}
              <section className="panel block-list">
                <div className="panel-heading">
                  <h2>{t("Manual availability blocks")}</h2>
                </div>
                {blocks.length ? (
                  blocks.map((b) => (
                    <div className="list-row" key={b.id}>
                      <span>
                        <strong>{unitName(b.unit_id)}</strong> ·{" "}
                        {b.reason || t("Unavailable")}
                        <small>
                          {dateLabel(b.start_date)} → {dateLabel(b.end_date)}
                        </small>
                      </span>
                      <ConfirmAction
                        action={removeBlock}
                        id={b.id}
                        label="Remove block"
                        message="Remove this availability block? These dates may become available."
                        onSuccess={(r) => setToast(r.message)}
                      />
                    </div>
                  ))
                ) : (
                  <p className="padded muted">
                    {t("No manually blocked dates.")}
                  </p>
                )}
              </section>
            </>
          )}
          {page === "reservations" && (
            <section className="panel">
              <div className="reservation-filters">
                <label className="search-field">
                  <Search size={16} />
                  <input
                    aria-label={t("Search reservations")}
                    placeholder={t("Search guest or unit…")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <select
                  aria-label={t("Filter source")}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="all">{t("All sources")}</option>
                  <option value="direct">{t("Direct")}</option>
                  <option value="airbnb">Airbnb</option>
                  <option value="booking_com">Booking.com</option>
                </select>
                <select
                  aria-label={t("Filter status")}
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="all">{t("All statuses")}</option>
                  {["confirmed", "pending", "cancelled", "external_block"].map(
                    (s) => (
                      <option key={s} value={s}>
                        {t(statusLabels[s] || s)}
                      </option>
                    ),
                  )}
                </select>
                <label>
                  {" "}
                  {t("From")}{" "}
                  <input
                    aria-label={t("Reservations from")}
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  {" "}
                  {t("Through")}{" "}
                  <input
                    aria-label={t("Reservations through")}
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </div>
              {filtered.length ? (
                reservationRows(filtered)
              ) : (
                <Empty
                  title={t("No reservations found")}
                  description="Try another filter, add a direct reservation, or import an external calendar."
                />
              )}
            </section>
          )}
          {page === "properties" && (
            <>
              <div className="section-title">
                <h2>
                  {properties.length} {t("properties")}
                </h2>
                <Button onClick={() => open({ kind: "property" })}>
                  <Plus size={16} /> {t("Add property")}{" "}
                </Button>
              </div>
              {properties.map((p) => (
                <section className="panel property-panel" key={p.id}>
                  <div className="panel-heading">
                    <div className="property-title">
                      <span className="property-icon">
                        <Building2 size={24} />
                      </span>
                      <div>
                        <h2>{p.name}</h2>
                        <p>
                          {p.address || t("No address added")} · {p.timezone} ·{" "}
                          {p.currency}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => open({ kind: "property", value: p })}
                    >
                      {" "}
                      {t("Edit property")}{" "}
                    </Button>
                  </div>
                  <div className="unit-cards">
                    {data.units
                      .filter((u) => u.property_id === p.id)
                      .map((u) => (
                        <article className="unit-card" key={u.id}>
                          <BedDouble size={22} />
                          <span
                            className={`status ${u.active ? "confirmed" : "cancelled"}`}
                          >
                            {u.active ? t("Active") : t("Inactive")}
                          </span>
                          <h3>{u.name}</h3>
                          <p>
                            {u.description ||
                              t("Independently bookable physical inventory")}
                          </p>
                          <small>
                            <Users size={14} /> {t("Up to")} {u.capacity}{" "}
                            {t("guests")}{" "}
                          </small>
                          <div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => open({ kind: "unit", value: u })}
                            >
                              {" "}
                              {t("Edit unit")}{" "}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => open({ kind: "feed", unit: u })}
                            >
                              {" "}
                              {t("Availability feed")}{" "}
                            </Button>
                          </div>
                        </article>
                      ))}
                    <button
                      className="add-unit"
                      onClick={() =>
                        open({
                          kind: "unit",
                          value: {
                            id: "",
                            property_id: p.id,
                            name: "",
                            description: "",
                            capacity: 2,
                            active: true,
                          },
                        })
                      }
                    >
                      <Plus size={22} /> {t("Add a rental unit")}{" "}
                    </button>
                  </div>
                </section>
              ))}
            </>
          )}
          {page === "channels" && (
            <>
              <div className="notice">
                <ShieldCheck size={22} />
                <div>
                  <strong>{t("Read-only by design")}</strong>
                  <p>
                    {" "}
                    {t(
                      "Imports show unavailable dates, which may be bookings or calendar blocks. They do not update your live listings. Booking.com must offer calendar export for your listing. Do not connect export feeds to live channels yet.",
                    )}{" "}
                  </p>
                </div>
              </div>
              <div className="section-title">
                <h2>{t("Calendar connections")}</h2>
                <Button
                  disabled={!data.units.some((u) => u.active)}
                  onClick={() => open({ kind: "connection" })}
                >
                  <Plus size={16} /> {t("Connect a calendar")}{" "}
                </Button>
              </div>
              {connections.length ? (
                <div className="connection-grid">
                  {connections.map((c) => (
                    <section className="panel connection-card" key={c.id}>
                      <div className="connection-heading">
                        <span className={`channel-logo ${c.channel}`}>
                          {c.channel === "airbnb" ? "A" : "B."}
                        </span>
                        <div>
                          <h2>{sourceName(c.channel)}</h2>
                          <p>
                            {unitName(c.unit_id)} ·{" "}
                            {propertyName(c.property_id)}
                          </p>
                        </div>
                        <span
                          className={`status ${c.sync_status === "success" ? "confirmed" : "pending"}`}
                        >
                          {!c.sync_enabled
                            ? t("Paused")
                            : t(statusLabels[c.sync_status] || c.sync_status)}
                        </span>
                      </div>
                      <dl>
                        <dt>{t("Listing reference")}</dt>
                        <dd>{c.external_listing_id}</dd>
                        <dt>{t("Last synchronized")}</dt>
                        <dd>
                          {c.last_synced_at
                            ? new Date(c.last_synced_at).toLocaleString(
                                locale === "mk" ? "mk-MK" : "en-GB",
                              )
                            : t("Not yet synchronized")}
                        </dd>
                      </dl>
                      {c.last_error && (
                        <p className="form-error">{t(c.last_error)}</p>
                      )}
                      <div className="connection-actions">
                        <ActionForm
                          action={syncConnection}
                          submit="Sync now"
                          onSuccess={(r) => setToast(r.message)}
                        >
                          <input type="hidden" name="id" value={c.id} />
                        </ActionForm>
                        <Button
                          variant="outline"
                          onClick={() => open({ kind: "connection", value: c })}
                        >
                          {" "}
                          {t("Configure")}{" "}
                        </Button>
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    title={t("Bring your calendars together")}
                    description="Connect Airbnb and supported Booking.com calendars to the same physical unit. Your calendar URLs stay on the server."
                  />
                </section>
              )}
              <section className="panel history">
                <div className="panel-heading">
                  <div>
                    <h2>{t("Synchronization history")}</h2>
                    <p>{t("The 50 most recent runs in this workspace")}</p>
                  </div>
                  <RefreshCw size={19} />
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{t("Started")}</th>
                        <th>{t("Unit / channel")}</th>
                        <th>{t("Status")}</th>
                        <th>{t("Imported")}</th>
                        <th>{t("Updated")}</th>
                        <th>{t("Removed")}</th>
                        <th>{t("Conflicts")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.runs
                        .filter((r) =>
                          connections.some(
                            (c) => c.id === r.channel_connection_id,
                          ),
                        )
                        .map((r) => {
                          const c = connections.find(
                            (c) => c.id === r.channel_connection_id,
                          )!;
                          return (
                            <tr key={r.id}>
                              <td>
                                {new Date(r.started_at).toLocaleString(
                                  locale === "mk" ? "mk-MK" : "en-GB",
                                )}
                                <small>
                                  {r.error_message && t(r.error_message)}
                                </small>
                              </td>
                              <td>
                                {unitName(c.unit_id)}
                                <small>{sourceName(c.channel)}</small>
                              </td>
                              <td>{t(statusLabels[r.status] || r.status)}</td>
                              <td>{r.imported_count}</td>
                              <td>{r.updated_count}</td>
                              <td>{r.removed_count}</td>
                              <td>{r.conflict_count}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
                {!data.runs.length && (
                  <p className="padded muted">
                    {t("No synchronization runs yet.")}
                  </p>
                )}
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>{t("Unit availability exports")}</h2>
                    <p>
                      {" "}
                      {t(
                        "Private, revocable feeds for testing. No guest information is included.",
                      )}{" "}
                    </p>
                  </div>
                </div>
                {units.map((u) => (
                  <div className="list-row" key={u.id}>
                    <span>{u.name}</span>
                    <Button
                      variant="outline"
                      onClick={() => open({ kind: "feed", unit: u })}
                    >
                      {" "}
                      {t("Manage export feed")}{" "}
                    </Button>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "settings" && (
            <div className="settings-grid">
              <section className="panel padded">
                <h2>{t("Your profile")}</h2>
                <ActionForm
                  action={saveProfile}
                  onSuccess={(r) => setToast(r.message)}
                >
                  <label>
                    {" "}
                    {t("Display name")}{" "}
                    <input
                      name="display_name"
                      defaultValue={data.displayName}
                      required
                      maxLength={120}
                    />
                  </label>
                </ActionForm>
              </section>
              <section className="panel padded">
                <h2>{t("Property preferences")}</h2>
                <p className="muted">
                  {" "}
                  {t(
                    "Timezones and currencies are set per property. Dates are stored as calendar dates, with an exclusive check-out.",
                  )}{" "}
                </p>
                {properties.map((p) => (
                  <div className="list-row" key={p.id}>
                    <span>
                      <strong>{p.name}</strong>
                      <small>
                        {p.timezone} · {p.currency}
                      </small>
                    </span>
                    <Button
                      variant="outline"
                      onClick={() => open({ kind: "property", value: p })}
                    >
                      {" "}
                      {t("Edit")}{" "}
                    </Button>
                  </div>
                ))}
              </section>
              <section className="panel padded">
                <h2>{t("Account")}</h2>
                <p className="muted">
                  {" "}
                  {t(
                    "Channel imports never change your external listings.",
                  )}{" "}
                </p>
                <form action={logout}>
                  <Button variant="outline">{t("Sign out")}</Button>
                </form>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <span>{t("Staydesk · A little more room to breathe.")}</span>
            <span>
              <ShieldCheck size={14} /> {t("Read-only integrations")}{" "}
            </span>
          </footer>
        </main>
      </div>
      <MobileNavigation page={page} />
      {refreshing && (
        <span className="sr-only" role="status">
          {t("Refreshing workspace…")}
        </span>
      )}
      <dialog
        ref={dialog}
        className="modal"
        aria-labelledby="workspace-dialog-title"
        onCancel={() => setModal(null)}
        onClick={(e) => {
          const bounds = dialog.current?.getBoundingClientRect();
          if (
            e.target === dialog.current &&
            bounds &&
            (e.clientX < bounds.left ||
              e.clientX > bounds.right ||
              e.clientY < bounds.top ||
              e.clientY > bounds.bottom)
          )
            close();
        }}
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">{t("YOUR WORKSPACE")}</p>
            <h2 id="workspace-dialog-title">
              {modal?.kind === "property"
                ? t("Property details")
                : modal?.kind === "unit"
                  ? t("Physical unit")
                  : modal?.kind === "reservation"
                    ? t("Reservation details")
                    : modal?.kind === "block"
                      ? t("Block unavailable dates")
                      : modal?.kind === "feed"
                        ? t("Private availability feed")
                        : t("Calendar connection")}
            </h2>
          </div>
          <button
            className="icon-button"
            aria-label={t("Close dialog")}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        {modal && (
          <ModalBody
            key={JSON.stringify(modal)}
            modal={modal}
            data={data}
            saved={saved}
            notify={(r) => setToast(r.message)}
          />
        )}
      </dialog>
    </div>
  );
}

function ConfirmAction({
  action,
  id,
  label,
  message,
  onSuccess,
}: {
  action: Mutation;
  id: string;
  label: string;
  message: string;
  onSuccess: (r: ActionResult) => void;
}) {
  const { t } = useI18n();

  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => ref.current?.showModal()}
      >
        {t(label)}
      </Button>
      <dialog ref={ref} className="modal confirm-modal">
        <h2>{t(label)}?</h2>
        <p>{t(message)}</p>
        <ActionForm
          action={action}
          submit={t(label)}
          onSuccess={(r) => {
            onSuccess(r);
            ref.current?.close();
          }}
        >
          <input type="hidden" name="id" value={id} />
        </ActionForm>
        <Button variant="ghost" onClick={() => ref.current?.close()}>
          {" "}
          {t("Keep it")}{" "}
        </Button>
      </dialog>
    </>
  );
}
function InventoryFields({
  data,
  propertyId,
  unitId,
  onPropertyChange,
}: {
  data: Workspace;
  propertyId?: string;
  unitId?: string;
  onPropertyChange?: (propertyId: string) => void;
}) {
  const { t } = useI18n();

  const [pid, setPid] = useState(propertyId || data.properties[0]?.id || "");
  return (
    <>
      <label>
        {" "}
        {t("Property")}{" "}
        <select
          name="property_id"
          required
          value={pid}
          onChange={(e) => {
            setPid(e.target.value);
            onPropertyChange?.(e.target.value);
          }}
        >
          {data.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {" "}
        {t("Physical unit")}{" "}
        <select name="unit_id" required defaultValue={unitId} key={pid}>
          {data.units
            .filter(
              (u) => u.property_id === pid && (u.active || u.id === unitId),
            )
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {!u.active ? t(" (inactive)") : ""}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
function ModalBody({
  modal,
  data,
  saved,
  notify,
}: {
  modal: NonNullable<Modal>;
  data: Workspace;
  saved: (r: ActionResult) => void;
  notify: (r: ActionResult) => void;
}) {
  const existingReservation =
    modal.kind === "reservation" ? modal.value : undefined;
  const [currency, setCurrency] = useState(
    existingReservation?.currency ||
      data.properties.find((p) => p.id === existingReservation?.property_id)
        ?.currency ||
      data.properties[0]?.currency ||
      "EUR",
  );

  const { t, locale } = useI18n();
  const dateLocale = locale === "mk" ? mk : enGB;
  const sourceName = (value: string) => t(sourceLabel(value));
  const dateLabel = (value: string) =>
    format(parseISO(value), "dd MMM yyyy", { locale: dateLocale });

  if (modal.kind === "property") {
    const p = modal.value;
    return (
      <ActionForm action={saveProperty} onSuccess={saved}>
        {p && <input type="hidden" name="id" value={p.id} />}
        <label>
          {" "}
          {t("Property name")}{" "}
          <input
            name="name"
            defaultValue={p?.name}
            placeholder={t("e.g. Lakeside Guesthouse")}
            required
            maxLength={120}
          />
        </label>
        <label>
          {" "}
          {t("Address")} <input name="address" defaultValue={p?.address} />
        </label>
        <div className="form-grid">
          <label>
            {" "}
            {t("Timezone")}{" "}
            <input
              name="timezone"
              defaultValue={p?.timezone || "Europe/Skopje"}
              required
              placeholder="Europe/Skopje"
            />
            <small>{t("IANA timezone")}</small>
          </label>
          <label>
            {" "}
            {t("Currency")}{" "}
            <CurrencySelect defaultValue={p?.currency || "EUR"} />
            <small>{t("Currency changes do not convert prices.")}</small>
          </label>
        </div>
      </ActionForm>
    );
  }
  if (modal.kind === "unit") {
    const u = modal.value;
    return (
      <ActionForm action={saveUnit} onSuccess={saved}>
        {u?.id && <input type="hidden" name="id" value={u.id} />}
        <label>
          {" "}
          {t("Property")}{" "}
          <select
            name="property_id"
            defaultValue={u?.property_id}
            required
            disabled={Boolean(u?.id)}
          >
            {data.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {u?.id && (
            <input type="hidden" name="property_id" value={u.property_id} />
          )}
        </label>
        <label>
          {" "}
          {t("Unit name")}{" "}
          <input
            name="name"
            defaultValue={u?.name}
            required
            placeholder={t("e.g. Garden apartment")}
          />
        </label>
        <label>
          {" "}
          {t("Description")}{" "}
          <textarea name="description" defaultValue={u?.description} />
        </label>
        <label>
          {" "}
          {t("Guest capacity")}{" "}
          <input
            type="number"
            name="capacity"
            defaultValue={u?.capacity || 2}
            required
            min={1}
            max={100}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            name="active"
            defaultChecked={u?.active ?? true}
          />{" "}
          {t("Active and available for new direct reservations")}{" "}
        </label>
        <p className="fine-print">
          {" "}
          {t(
            "Each unit is physical inventory. Map both channel listings to this same unit. Deactivating it keeps existing reservations and calendar history.",
          )}{" "}
        </p>
      </ActionForm>
    );
  }
  if (modal.kind === "reservation") {
    const r = modal.value;
    if (r && r.source !== "direct")
      return (
        <div className="external-details">
          <div className="notice">
            <ShieldCheck size={20} />
            <p>
              {" "}
              {t("This")} {sourceName(r.source)}{" "}
              {t(
                "event is read-only. It represents unavailable dates; it may be a reservation or a calendar block. Manage changes on the original platform.",
              )}{" "}
            </p>
          </div>
          <dl>
            <dt>{t("Unit")}</dt>
            <dd>{data.units.find((u) => u.id === r.unit_id)?.name}</dd>
            <dt>{t("Check-in / start")}</dt>
            <dd>{dateLabel(r.check_in)}</dd>
            <dt>{t("Check-out / end")}</dt>
            <dd>{dateLabel(r.check_out)}</dd>
            <dt>{t("Status")}</dt>
            <dd>{t(statusLabels[r.status] || r.status)}</dd>
            <dt>{t("Guest and price")}</dt>
            <dd>{t("Not provided by the calendar")}</dd>
          </dl>
        </div>
      );
    return (
      <>
        <ActionForm action={saveReservation} onSuccess={saved}>
          {r && <input type="hidden" name="id" value={r.id} />}
          <InventoryFields
            data={data}
            propertyId={r?.property_id}
            unitId={r?.unit_id}
            onPropertyChange={(id) => {
              if (!r)
                setCurrency(
                  data.properties.find((p) => p.id === id)?.currency || "EUR",
                );
            }}
          />
          <label>
            {" "}
            {t("Guest name")}{" "}
            <input
              name="guest_name"
              defaultValue={r?.guest_name || ""}
              required
            />
          </label>
          <div className="form-grid">
            <label>
              {" "}
              {t("Email")}{" "}
              <input
                type="email"
                name="guest_email"
                defaultValue={r?.guest_email || ""}
              />
            </label>
            <label>
              {" "}
              {t("Phone")}{" "}
              <input name="guest_phone" defaultValue={r?.guest_phone || ""} />
            </label>
            <label>
              {" "}
              {t("Check-in")}{" "}
              <input
                type="date"
                name="check_in"
                defaultValue={r?.check_in}
                required
              />
            </label>
            <label>
              {" "}
              {t("Check-out")}{" "}
              <input
                type="date"
                name="check_out"
                defaultValue={r?.check_out}
                required
              />
            </label>
            <label>
              {" "}
              {t("Status")}{" "}
              <select name="status" defaultValue={r?.status || "confirmed"}>
                <option value="confirmed">{t("Confirmed")}</option>
                <option value="pending">{t("Pending (holds dates)")}</option>
                <option value="cancelled">{t("Cancelled")}</option>
              </select>
            </label>
            <label>
              {" "}
              {t("Total price (optional)")}{" "}
              <input
                name="total_price"
                type="number"
                min="0"
                step="0.01"
                defaultValue={r?.total_price ?? ""}
              />
            </label>
            <label>
              {" "}
              {t("Currency")}{" "}
              <CurrencySelect value={currency} onChange={setCurrency} />
            </label>
          </div>
          <label>
            {" "}
            {t("Notes")} <textarea name="notes" defaultValue={r?.notes} />
          </label>
          <p className="fine-print">
            {" "}
            {t(
              "Check-out is exclusive. Pending and confirmed bookings hold availability. Conflicting direct bookings are rejected by the database.",
            )}{" "}
          </p>
        </ActionForm>
        {r && r.status !== "cancelled" && (
          <div className="cancel-action">
            <ConfirmAction
              action={cancelReservation}
              id={r.id}
              label="Cancel reservation"
              message="Cancel this direct reservation and release its dates?"
              onSuccess={saved}
            />
          </div>
        )}
      </>
    );
  }
  if (modal.kind === "block")
    return (
      <ActionForm action={saveBlock} onSuccess={saved}>
        <InventoryFields data={data} />
        <div className="form-grid">
          <label>
            {" "}
            {t("Start date")} <input name="start_date" type="date" required />
          </label>
          <label>
            {" "}
            {t("End date (exclusive)")}{" "}
            <input name="end_date" type="date" required />
          </label>
        </div>
        <label>
          {" "}
          {t("Reason")}{" "}
          <input
            name="reason"
            placeholder={t("e.g. Owner stay or maintenance")}
          />
        </label>
      </ActionForm>
    );
  if (modal.kind === "connection") {
    const c = modal.value;
    return (
      <ActionForm
        action={c ? updateConnection : saveConnection}
        onSuccess={saved}
        submit={c ? t("Update connection") : t("Connect calendar")}
      >
        {c ? (
          <>
            <input type="hidden" name="id" value={c.id} />
            <p>
              {sourceName(c.channel)} ·{" "}
              {data.units.find((u) => u.id === c.unit_id)?.name}
            </p>
            <label className="checkbox">
              <input
                type="checkbox"
                name="sync_enabled"
                defaultChecked={c.sync_enabled}
              />{" "}
              {t("Enable manual synchronization")}{" "}
            </label>
          </>
        ) : (
          <>
            <InventoryFields data={data} />
            <label>
              {" "}
              {t("Channel")}{" "}
              <select name="channel">
                <option value="airbnb">Airbnb</option>
                <option value="booking_com">
                  {" "}
                  {t("Booking.com (where calendar export is available)")}{" "}
                </option>
              </select>
            </label>
            <label>
              {" "}
              {t("Listing reference")}{" "}
              <input
                name="external_listing_id"
                required
                placeholder={t("Your listing ID or a recognizable reference")}
              />
            </label>
          </>
        )}
        <label>
          {c ? t("Replace calendar URL (optional)") : t("Calendar export URL")}
          <input
            name="calendar_import_url"
            type="url"
            required={!c}
            placeholder="https://…"
            autoComplete="off"
          />
          <small>
            {" "}
            {t(
              "The URL is treated as a credential and is not sent back to your browser.",
            )}{" "}
          </small>
        </label>
        <div className="notice">
          <p>
            {" "}
            {t(
              "Copy the export URL from your listing’s calendar settings. Booking.com export is not offered for every listing. No Booking.com or Airbnb password is needed.",
            )}{" "}
          </p>
        </div>
      </ActionForm>
    );
  }
  if (modal.kind === "feed")
    return (
      <>
        <p>
          {" "}
          {t("Availability for")} <strong>{modal.unit.name}</strong>
          {t(
            ". Generating a new feed revokes the previous URL. Keep it private and use it for testing only.",
          )}{" "}
        </p>
        <ActionForm
          action={rotateFeed}
          submit="Generate / rotate feed URL"
          confirmation="Generate a new private feed URL? Any previous URL for this unit will stop working."
          onSuccess={notify}
        >
          <input type="hidden" name="unit_id" value={modal.unit.id} />
        </ActionForm>
        <div className="cancel-action">
          <ActionForm
            action={rotateFeed}
            submit="Revoke feed"
            confirmation="Revoke this unit's availability feed? Its current URL will stop working."
            onSuccess={notify}
          >
            <input type="hidden" name="unit_id" value={modal.unit.id} />
            <input type="hidden" name="revoke" value="true" />
          </ActionForm>
        </div>
      </>
    );
  return null;
}
