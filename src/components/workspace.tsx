"use client";
import Link from "next/link";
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
const sourceName = (s: string) =>
  s === "booking_com" ? "Booking.com" : s === "airbnb" ? "Airbnb" : "Direct";
const dateLabel = (s: string) => format(parseISO(s), "dd MMM yyyy");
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
  const [result, setResult] = useState<ActionResult>();
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        if (confirmation && !window.confirm(confirmation))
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
      {result?.message && (
        <div className={result.ok ? "success" : "form-error"} role="status">
          {result.message}
        </div>
      )}
      {result?.feedUrl && (
        <label>
          Private feed URL
          <input
            readOnly
            value={result.feedUrl}
            onFocus={(e) => e.target.select()}
          />
          <small>
            Treat this URL as a password. It contains no guest details.
          </small>
        </label>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Working…" : submit}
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
  return (
    <div className="empty">
      <BedDouble size={30} />
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function WorkspaceApp({
  data,
  page,
}: {
  data: Workspace;
  page: string;
}) {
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
    data.units.find((u) => u.id === id)?.name || "Unit";
  const propertyName = (id: string) =>
    data.properties.find((p) => p.id === id)?.name || "Property";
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
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Guest / calendar event</th>
              <th>Unit</th>
              <th>Check-in</th>
              <th>Check-out</th>
              <th>Source</th>
              <th>Status</th>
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
                    {r.guest_name || "External calendar block"}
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
                    {r.status.replaceAll("_", " ")}
                  </span>
                </td>
                <td>
                  <button
                    className="icon-button"
                    aria-label="View reservation"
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
            <h2>{format(start, "MMMM yyyy")}</h2>
            <p>
              {units.filter((u) => u.active).length} active units · check-out
              dates are available
            </p>
          </div>
          <div className="toolbar">
            <div className="segmented">
              <button
                className={period === "week" ? "selected" : ""}
                onClick={() => setPeriod("week")}
              >
                Week
              </button>
              <button
                className={period === "month" ? "selected" : ""}
                onClick={() => setPeriod("month")}
              >
                Month
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCalendarDate(format(new Date(), "yyyy-MM-dd"))}
            >
              Today
            </Button>
            <button
              className="icon-button"
              aria-label="Previous period"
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
              aria-label="Next period"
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
          <div className="calendar-grid" style={{ minWidth: days * 80 + 180 }}>
            <div
              className="calendar-row calendar-head"
              style={{
                gridTemplateColumns: `180px repeat(${days},minmax(80px,1fr))`,
              }}
            >
              <div className="unit-cell">UNITS / DATES</div>
              {dates.map((d) => (
                <div
                  key={d.toISOString()}
                  className={
                    format(d, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd")
                      ? "today"
                      : ""
                  }
                >
                  <small>{format(d, "EEE")}</small>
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
                    label: r.guest_name || `${sourceName(r.source)} · blocked`,
                    source: r.source,
                    r,
                  })),
                  ...manual.map((b) => ({
                    id: b.id,
                    start: b.start_date,
                    end: b.end_date,
                    label: b.reason || "Manual block",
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
                            aria-label={`${unit.name}, ${day}: ${unavailable ? "unavailable" : "available"}`}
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
                            title={`${item.label}, ${dateLabel(item.start)} – ${dateLabel(item.end)}${conflict ? " · Conflict" : ""}`}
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
              <i className="direct" />
              Direct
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
              <i className="manual" />
              Manual block
            </span>
          </div>
          <span className="muted">Pending reservations hold availability</span>
        </div>
        {!units.some((u) => u.active) && (
          <Empty
            title="A place for every stay"
            description="Add your first physical unit to start using the calendar."
            action={
              <Button onClick={() => open({ kind: "unit" })}>Add unit</Button>
            }
          />
        )}
      </section>
    );
  }

  const titles: Record<string, [string, string]> = {
    dashboard: [
      "Your property, at a glance.",
      "A little clarity for a busy day. Here’s what’s happening.",
    ],
    calendar: [
      "Every stay. One clear view.",
      "Your physical units and availability across every connected calendar.",
    ],
    reservations: [
      "Reservations",
      "Keep track of arrivals, departures, and the stays in between.",
    ],
    properties: [
      "Properties & units",
      "A home for every independently bookable room or rental.",
    ],
    channels: [
      "Your channels, connected.",
      "Import unavailable dates from your existing listing calendars.",
    ],
    settings: [
      "Workspace settings",
      "Make Staydesk feel at home in your operation.",
    ],
  };
  return (
    <div className="app-shell">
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
            <strong>Your workspace</strong>
            <small>
              {data.properties.length}{" "}
              {data.properties.length === 1 ? "property" : "properties"}
            </small>
          </div>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {nav.map((n) => (
            <Link
              key={n.id}
              href={n.id === "dashboard" ? "/" : `/${n.id}`}
              className={page === n.id ? "active" : ""}
            >
              <n.icon size={19} />
              {n.label}
              {n.id === "channels" && warnings.length > 0 && (
                <span className="nav-count">{warnings.length}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="read-only-card">
            <ShieldCheck size={19} />
            <strong>Your listings, protected.</strong>
            <p>Channel imports are read-only. You’re always in control.</p>
          </div>
          <Link
            className={page === "settings" ? "active" : ""}
            href="/settings"
          >
            <Settings2 size={18} />
            Settings
          </Link>
          <a
            href="https://www.airbnb.com/help/article/99"
            target="_blank"
            rel="noreferrer"
          >
            <CircleHelp size={18} />
            Calendar help
            <ArrowUpRight size={14} />
          </a>
          <form action={logout}>
            <button className="sidebar-logout">
              <LogOut size={17} />
              Sign out
            </button>
          </form>
          <div className="profile">
            <span className="workspace-avatar">
              {data.displayName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{data.displayName}</strong>
              <small>Property owner</small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            Workspace <span className="breadcrumb">/</span>{" "}
            <strong>
              {nav.find((n) => n.id === page)?.label || "Settings"}
            </strong>
          </span>
          <div className="topbar-right">
            <span className="live-dot" />
            Read-only channel imports
            <span className="top-date">
              {format(new Date(), "EEE, dd MMM yyyy")}
            </span>
          </div>
        </header>
        <main className="main-content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">
                {page === "dashboard"
                  ? "WELCOME TO YOUR WORKSPACE"
                  : "STAYDESK / " + page.toUpperCase()}
              </p>
              <h1>{titles[page][0]}</h1>
              <p>{titles[page][1]}</p>
            </div>
            <Button
              disabled={!data.units.some((u) => u.active)}
              onClick={() => open({ kind: "reservation" })}
            >
              <Plus size={17} />
              New reservation
            </Button>
          </div>
          {toast && (
            <div role="status" className="toast">
              <Check size={17} />
              {toast}
              <button
                aria-label="Dismiss notification"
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
                aria-label="Filter by property"
                value={property}
                onChange={(e) => setProperty(e.target.value)}
              >
                <option value="all">All properties</option>
                {data.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="muted">
              {units.filter((u) => u.active).length} active units across{" "}
              {properties.length}{" "}
              {properties.length === 1 ? "property" : "properties"}
            </span>
          </div>
          {data.properties.length === 0 && (
            <section className="onboarding">
              <div>
                <p className="eyebrow">LET’S GET YOU SETTLED</p>
                <h2>A clearer calendar starts with your property.</h2>
                <p>
                  1. Create a property → 2. Add physical units → 3. Connect
                  calendars → 4. Import dates
                </p>
              </div>
              <Button onClick={() => open({ kind: "property" })}>
                <Plus size={16} />
                Create first property
              </Button>
            </section>
          )}
          {conflicts.length > 0 && (
            <div className="notice danger">
              <AlertTriangle size={20} />
              <div>
                <strong>
                  {conflicts.length} availability{" "}
                  {conflicts.length === 1 ? "conflict needs" : "conflicts need"}{" "}
                  attention
                </strong>
                <p>
                  Overlapping external events are preserved. Review the calendar
                  and resolve bookings with the original platforms.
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
                        Review overlapping {c.kind}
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
                    label: "Occupied units today",
                    value: occupied.size,
                    detail: `of ${units.filter((u) => u.active).length} active units · includes blocks`,
                    icon: BedDouble,
                  },
                  {
                    label: "Arrivals today",
                    value: arrivals.length,
                    detail: "Check-ins and external blocks",
                    icon: ArrowDownLeft,
                  },
                  {
                    label: "Departures today",
                    value: departures.length,
                    detail: "Check-outs and released dates",
                    icon: ArrowUpRight,
                  },
                  {
                    label: "Upcoming stays & blocks",
                    value: upcoming.length,
                    detail: `${properties.length} properties · ${units.length} total units`,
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
                      <h2>Coming up next</h2>
                      <p>Your upcoming reservations and calendar blocks</p>
                    </div>
                    <Link href="/reservations" className="text-link">
                      View all <ArrowUpRight size={15} />
                    </Link>
                  </div>
                  {upcoming.length ? (
                    reservationRows(upcoming.slice(0, 5))
                  ) : (
                    <Empty
                      title="Ready for your next guest"
                      description="Create a direct reservation or import a channel calendar to see upcoming stays."
                    />
                  )}
                </section>
                <section className="panel channel-summary">
                  <div className="panel-heading">
                    <div>
                      <h2>Channel health</h2>
                      <p>A quick check on your connections</p>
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
                            {matches.length} connected{" "}
                            {matches.length === 1 ? "listing" : "listings"}
                          </small>
                        </div>
                        <span
                          className={`status ${matches.length && matches.every((c) => c.sync_status === "success") ? "confirmed" : "pending"}`}
                        >
                          {matches.length ? "Review status" : "Not connected"}
                        </span>
                      </div>
                    );
                  })}
                  <div className="channel-note">
                    <Clock3 size={15} />
                    <span>
                      Calendar feeds update when you run a sync. Changes are not
                      real-time.
                    </span>
                  </div>
                  <Link className="text-link" href="/channels">
                    Manage connections <ArrowUpRight size={15} />
                  </Link>
                </section>
              </div>
              {warnings.length > 0 && (
                <div className="notice">
                  <RefreshCw size={19} />
                  <div>
                    <strong>
                      {warnings.length} connections need a refresh
                    </strong>
                    <p>
                      A calendar has not synced yet, failed, or was last synced
                      over 24 hours ago.{" "}
                      <Link href="/channels">Review connections →</Link>
                    </p>
                  </div>
                </div>
              )}
              <div className="section-title">
                <div>
                  <h2>Your reservation calendar</h2>
                  <p>A clear view of the days ahead.</p>
                </div>
                <Link className="text-link" href="/calendar">
                  Open calendar <ArrowUpRight size={15} />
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
                    <span className="muted">active stays / blocks</span>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "calendar" && (
            <>
              <div className="section-title">
                <span className="muted">
                  Blank cells are available. Colored blocks are unavailable.
                </span>
                <Button
                  variant="outline"
                  disabled={!data.units.some((u) => u.active)}
                  onClick={() => open({ kind: "block" })}
                >
                  <Ban size={16} />
                  Block dates
                </Button>
              </div>
              {calendar()}
              <section className="panel block-list">
                <div className="panel-heading">
                  <h2>Manual availability blocks</h2>
                </div>
                {blocks.length ? (
                  blocks.map((b) => (
                    <div className="list-row" key={b.id}>
                      <span>
                        <strong>{unitName(b.unit_id)}</strong> ·{" "}
                        {b.reason || "Unavailable"}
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
                  <p className="padded muted">No manually blocked dates.</p>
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
                    aria-label="Search reservations"
                    placeholder="Search guest or unit…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <select
                  aria-label="Filter source"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="all">All sources</option>
                  <option value="direct">Direct</option>
                  <option value="airbnb">Airbnb</option>
                  <option value="booking_com">Booking.com</option>
                </select>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="all">All statuses</option>
                  {["confirmed", "pending", "cancelled", "external_block"].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
                <label>
                  From
                  <input
                    aria-label="Reservations from"
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  Through
                  <input
                    aria-label="Reservations through"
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
                  title="No reservations found"
                  description="Try another filter, add a direct reservation, or import an external calendar."
                />
              )}
            </section>
          )}
          {page === "properties" && (
            <>
              <div className="section-title">
                <h2>{properties.length} properties</h2>
                <Button onClick={() => open({ kind: "property" })}>
                  <Plus size={16} />
                  Add property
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
                          {p.address || "No address added"} · {p.timezone} ·{" "}
                          {p.currency}
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => open({ kind: "property", value: p })}
                    >
                      Edit property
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
                            {u.active ? "Active" : "Inactive"}
                          </span>
                          <h3>{u.name}</h3>
                          <p>
                            {u.description ||
                              "Independently bookable physical inventory"}
                          </p>
                          <small>
                            <Users size={14} /> Up to {u.capacity} guests
                          </small>
                          <div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => open({ kind: "unit", value: u })}
                            >
                              Edit unit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => open({ kind: "feed", unit: u })}
                            >
                              Availability feed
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
                      <Plus size={22} />
                      Add a rental unit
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
                  <strong>Read-only by design</strong>
                  <p>
                    Imports show unavailable dates, which may be bookings or
                    calendar blocks. They do not update your live listings.
                    Booking.com must offer calendar export for your listing. Do
                    not connect export feeds to live channels yet.
                  </p>
                </div>
              </div>
              <div className="section-title">
                <h2>Calendar connections</h2>
                <Button
                  disabled={!data.units.some((u) => u.active)}
                  onClick={() => open({ kind: "connection" })}
                >
                  <Plus size={16} />
                  Connect a calendar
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
                          {!c.sync_enabled ? "Paused" : c.sync_status}
                        </span>
                      </div>
                      <dl>
                        <dt>Listing reference</dt>
                        <dd>{c.external_listing_id}</dd>
                        <dt>Last synchronized</dt>
                        <dd>
                          {c.last_synced_at
                            ? new Date(c.last_synced_at).toLocaleString()
                            : "Not yet synchronized"}
                        </dd>
                      </dl>
                      {c.last_error && (
                        <p className="form-error">{c.last_error}</p>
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
                          Configure
                        </Button>
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <section className="panel">
                  <Empty
                    title="Bring your calendars together"
                    description="Connect Airbnb and supported Booking.com calendars to the same physical unit. Your calendar URLs stay on the server."
                  />
                </section>
              )}
              <section className="panel history">
                <div className="panel-heading">
                  <div>
                    <h2>Synchronization history</h2>
                    <p>The 50 most recent runs in this workspace</p>
                  </div>
                  <RefreshCw size={19} />
                </div>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Started</th>
                        <th>Unit / channel</th>
                        <th>Status</th>
                        <th>Imported</th>
                        <th>Updated</th>
                        <th>Removed</th>
                        <th>Conflicts</th>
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
                                {new Date(r.started_at).toLocaleString()}
                                <small>{r.error_message}</small>
                              </td>
                              <td>
                                {unitName(c.unit_id)}
                                <small>{sourceName(c.channel)}</small>
                              </td>
                              <td>{r.status}</td>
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
                  <p className="padded muted">No synchronization runs yet.</p>
                )}
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Unit availability exports</h2>
                    <p>
                      Private, revocable feeds for testing. No guest information
                      is included.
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
                      Manage export feed
                    </Button>
                  </div>
                ))}
              </section>
            </>
          )}
          {page === "settings" && (
            <div className="settings-grid">
              <section className="panel padded">
                <h2>Your profile</h2>
                <ActionForm
                  action={saveProfile}
                  onSuccess={(r) => setToast(r.message)}
                >
                  <label>
                    Display name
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
                <h2>Property preferences</h2>
                <p className="muted">
                  Timezones and currencies are set per property. Dates are
                  stored as calendar dates, with an exclusive check-out.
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
                      Edit
                    </Button>
                  </div>
                ))}
              </section>
              <section className="panel padded">
                <h2>Account</h2>
                <p className="muted">
                  Channel imports never change your external listings.
                </p>
                <form action={logout}>
                  <Button variant="outline">Sign out</Button>
                </form>
              </section>
            </div>
          )}
          <footer className="page-footer">
            <span>Staydesk · A little more room to breathe.</span>
            <span>
              <ShieldCheck size={14} />
              Read-only integrations
            </span>
          </footer>
        </main>
      </div>
      <dialog
        ref={dialog}
        className="modal"
        onCancel={() => setModal(null)}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="modal-heading">
          <div>
            <p className="eyebrow">YOUR WORKSPACE</p>
            <h2>
              {modal?.kind === "property"
                ? "Property details"
                : modal?.kind === "unit"
                  ? "Physical unit"
                  : modal?.kind === "reservation"
                    ? "Reservation details"
                    : modal?.kind === "block"
                      ? "Block unavailable dates"
                      : modal?.kind === "feed"
                        ? "Private availability feed"
                        : "Calendar connection"}
            </h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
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
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => ref.current?.showModal()}
      >
        {label}
      </Button>
      <dialog ref={ref} className="modal confirm-modal">
        <h2>{label}?</h2>
        <p>{message}</p>
        <ActionForm
          action={action}
          submit={label}
          onSuccess={(r) => {
            onSuccess(r);
            ref.current?.close();
          }}
        >
          <input type="hidden" name="id" value={id} />
        </ActionForm>
        <Button variant="ghost" onClick={() => ref.current?.close()}>
          Keep it
        </Button>
      </dialog>
    </>
  );
}
function InventoryFields({
  data,
  propertyId,
  unitId,
}: {
  data: Workspace;
  propertyId?: string;
  unitId?: string;
}) {
  const [pid, setPid] = useState(propertyId || data.properties[0]?.id || "");
  return (
    <>
      <label>
        Property
        <select
          name="property_id"
          required
          value={pid}
          onChange={(e) => setPid(e.target.value)}
        >
          {data.properties.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Physical unit
        <select name="unit_id" required defaultValue={unitId} key={pid}>
          {data.units
            .filter(
              (u) => u.property_id === pid && (u.active || u.id === unitId),
            )
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {!u.active ? " (inactive)" : ""}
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
  if (modal.kind === "property") {
    const p = modal.value;
    return (
      <ActionForm action={saveProperty} onSuccess={saved}>
        {p && <input type="hidden" name="id" value={p.id} />}
        <label>
          Property name
          <input
            name="name"
            defaultValue={p?.name}
            placeholder="e.g. Lakeside Guesthouse"
            required
            maxLength={120}
          />
        </label>
        <label>
          Address
          <input name="address" defaultValue={p?.address} />
        </label>
        <div className="form-grid">
          <label>
            Timezone
            <input
              name="timezone"
              defaultValue={p?.timezone || "Europe/Skopje"}
              required
              placeholder="Europe/Skopje"
            />
            <small>IANA timezone</small>
          </label>
          <label>
            Currency
            <input
              name="currency"
              defaultValue={p?.currency || "EUR"}
              required
              pattern="[A-Z]{3}"
              maxLength={3}
            />
            <small>Three-letter currency code</small>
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
          Property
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
          Unit name
          <input
            name="name"
            defaultValue={u?.name}
            required
            placeholder="e.g. Garden apartment"
          />
        </label>
        <label>
          Description
          <textarea name="description" defaultValue={u?.description} />
        </label>
        <label>
          Guest capacity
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
          />
          Active and available for new direct reservations
        </label>
        <p className="fine-print">
          Each unit is physical inventory. Map both channel listings to this
          same unit. Deactivating it keeps existing reservations and calendar
          history.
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
              This {sourceName(r.source)} event is read-only. It represents
              unavailable dates; it may be a reservation or a calendar block.
              Manage changes on the original platform.
            </p>
          </div>
          <dl>
            <dt>Unit</dt>
            <dd>{data.units.find((u) => u.id === r.unit_id)?.name}</dd>
            <dt>Check-in / start</dt>
            <dd>{dateLabel(r.check_in)}</dd>
            <dt>Check-out / end</dt>
            <dd>{dateLabel(r.check_out)}</dd>
            <dt>Status</dt>
            <dd>{r.status.replaceAll("_", " ")}</dd>
            <dt>Guest and price</dt>
            <dd>Not provided by the calendar</dd>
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
          />
          <label>
            Guest name
            <input
              name="guest_name"
              defaultValue={r?.guest_name || ""}
              required
            />
          </label>
          <div className="form-grid">
            <label>
              Email
              <input
                type="email"
                name="guest_email"
                defaultValue={r?.guest_email || ""}
              />
            </label>
            <label>
              Phone
              <input name="guest_phone" defaultValue={r?.guest_phone || ""} />
            </label>
            <label>
              Check-in
              <input
                type="date"
                name="check_in"
                defaultValue={r?.check_in}
                required
              />
            </label>
            <label>
              Check-out
              <input
                type="date"
                name="check_out"
                defaultValue={r?.check_out}
                required
              />
            </label>
            <label>
              Status
              <select name="status" defaultValue={r?.status || "confirmed"}>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending (holds dates)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label>
              Total price (optional)
              <input
                name="total_price"
                type="number"
                min="0"
                step="0.01"
                defaultValue={r?.total_price ?? ""}
              />
            </label>
            <label>
              Currency
              <input
                name="currency"
                defaultValue={
                  r?.currency ||
                  data.properties.find((p) => p.id === r?.property_id)
                    ?.currency ||
                  data.properties[0]?.currency ||
                  "EUR"
                }
                pattern="[A-Z]{3}"
                required
              />
            </label>
          </div>
          <label>
            Notes
            <textarea name="notes" defaultValue={r?.notes} />
          </label>
          <p className="fine-print">
            Check-out is exclusive. Pending and confirmed bookings hold
            availability. Conflicting direct bookings are rejected by the
            database.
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
            Start date
            <input name="start_date" type="date" required />
          </label>
          <label>
            End date (exclusive)
            <input name="end_date" type="date" required />
          </label>
        </div>
        <label>
          Reason
          <input name="reason" placeholder="e.g. Owner stay or maintenance" />
        </label>
      </ActionForm>
    );
  if (modal.kind === "connection") {
    const c = modal.value;
    return (
      <ActionForm
        action={c ? updateConnection : saveConnection}
        onSuccess={saved}
        submit={c ? "Update connection" : "Connect calendar"}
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
              />
              Enable manual synchronization
            </label>
          </>
        ) : (
          <>
            <InventoryFields data={data} />
            <label>
              Channel
              <select name="channel">
                <option value="airbnb">Airbnb</option>
                <option value="booking_com">
                  Booking.com (where calendar export is available)
                </option>
              </select>
            </label>
            <label>
              Listing reference
              <input
                name="external_listing_id"
                required
                placeholder="Your listing ID or a recognizable reference"
              />
            </label>
          </>
        )}
        <label>
          {c ? "Replace calendar URL (optional)" : "Calendar export URL"}
          <input
            name="calendar_import_url"
            type="url"
            required={!c}
            placeholder="https://…"
            autoComplete="off"
          />
          <small>
            The URL is treated as a credential and is not sent back to your
            browser.
          </small>
        </label>
        <div className="notice">
          <p>
            Copy the export URL from your listing’s calendar settings.
            Booking.com export is not offered for every listing. No Booking.com
            or Airbnb password is needed.
          </p>
        </div>
      </ActionForm>
    );
  }
  if (modal.kind === "feed")
    return (
      <>
        <p>
          Availability for <strong>{modal.unit.name}</strong>. Generating a new
          feed revokes the previous URL. Keep it private and use it for testing
          only.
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
