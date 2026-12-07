import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  Menu,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  X,
} from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { clearAuthStorage } from "@/lib/auth-token";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  alertApi,
  missionApi,
  MISSIONS_CHANGED,
  SOURCE_LABEL,
  type Mission,
  type ThreatAlert,
} from "@/api/threat";
import { ALERTS_CHANGED, notifyAlertsChanged } from "@/components/threat/AlertWatcher";
import { LEVEL_COLOR, countsText, timeAgo } from "@/lib/threat-ui";

/* ================================================================== */
/* Global search: pages + missions + alerts (all from the real API)    */
/* ================================================================== */

const PAGES: { to: string; label: string; kw: string }[] = [
  { to: "/", label: "Dashboard", kw: "home overview status map" },
  {
    to: "/webcam",
    label: "Live Drone / Webcam",
    kw: "drone camera live stream rtsp mission patrol",
  },
  { to: "/image-detection", label: "Image Detection", kw: "photo upload check single" },
  { to: "/video-detection", label: "Video Detection", kw: "clip file upload recording" },
  { to: "/history", label: "Mission Report", kw: "history records missions log sightings" },
  { to: "/alerts", label: "Alert Rules", kw: "threat animals levels rules cameras alert log" },
  { to: "/analytics", label: "Analytics", kw: "charts stats trends" },
  { to: "/profile", label: "Profile", kw: "account email password" },
  { to: "/settings", label: "Settings", kw: "drone stream defaults display system" },
];

type Row =
  | { kind: "page"; id: string; label: string; to: string }
  | { kind: "mission"; id: string; label: string; sub: string; missionId: string }
  | { kind: "alert"; id: string; label: string; sub: string; missionId: string | null }
  | { kind: "all"; id: string; label: string };

/** Recent alerts, cached briefly so opening the search box doesn't refetch each time. */
let alertCache: { at: number; alerts: ThreatAlert[] } | null = null;
async function recentAlerts(): Promise<ThreatAlert[]> {
  if (alertCache && Date.now() - alertCache.at < 30000) return alertCache.alerts;
  try {
    const { data } = await alertApi.list({ limit: 200 });
    alertCache = { at: Date.now(), alerts: data.alerts };
    return data.alerts;
  } catch {
    return [];
  }
}

function SiteSearch({
  autoFocus,
  onDone,
  className,
}: {
  autoFocus?: boolean;
  onDone?: () => void;
  className?: string;
}) {
  const navigate = useNavigate();
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [alerts, setAlerts] = useState<ThreatAlert[]>([]);
  const [searching, setSearching] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isMac = useMemo(
    () => typeof navigator !== "undefined" && /(Mac|iPhone|iPad)/i.test(navigator.userAgent),
    [],
  );

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(
        document.activeElement?.tagName ?? "",
      );
      const isK = e.key?.toLowerCase() === "k" && (e.metaKey || e.ctrlKey);
      if (isK || (e.key === "/" && !typing)) {
        if (window.innerWidth < 640 && !autoFocus) return;
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const invalidate = () => {
      alertCache = null;
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    window.addEventListener(ALERTS_CHANGED, invalidate);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener(ALERTS_CHANGED, invalidate);
    };
  }, [autoFocus]);

  const q = term.trim().toLowerCase();

  // Server-side mission search + recent alerts, debounced while typing.
  useEffect(() => {
    if (q.length < 2) {
      setMissions([]);
      setAlerts([]);
      setSearching(false);
      return;
    }
    let live = true;
    setSearching(true);
    const t = setTimeout(async () => {
      const [m, a] = await Promise.all([
        missionApi
          .list({ q, limit: 6 })
          .then((r) => r.data.missions)
          .catch(() => [] as Mission[]),
        recentAlerts(),
      ]);
      if (!live) return;
      setMissions(m);
      setAlerts(
        a
          .filter((x) =>
            [x.primaryLabel, x.primaryThreat, x.level, x.cameraName, countsText(x.counts)]
              .join(" ")
              .toLowerCase()
              .includes(q),
          )
          .slice(0, 6),
      );
      setSearching(false);
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const rows: Row[] = useMemo(() => {
    const pages = (q ? PAGES.filter((p) => `${p.label} ${p.kw}`.toLowerCase().includes(q)) : PAGES)
      .slice(0, q ? 6 : 5)
      .map<Row>((p) => ({ kind: "page", id: `pg:${p.to}`, label: p.label, to: p.to }));
    if (!q) return pages;
    return [
      ...pages,
      ...missions.map<Row>((m) => ({
        kind: "mission",
        id: `m:${m.id}`,
        label: m.name,
        sub: `${SOURCE_LABEL[m.source]} · ${new Date(m.startedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · ${m.alertCount} alert${m.alertCount === 1 ? "" : "s"}`,
        missionId: m.id,
      })),
      ...alerts.map<Row>((a) => ({
        kind: "alert",
        id: `a:${a.id}`,
        label: `${a.level} · ${a.primaryLabel}`,
        sub: `${countsText(a.counts)}${a.cameraName ? ` · ${a.cameraName}` : ""} · ${timeAgo(a.createdAt)}`,
        missionId: a.missionId,
      })),
      { kind: "all", id: "all", label: `Search all missions for “${term.trim()}”` },
    ];
  }, [q, missions, alerts, term]);

  useEffect(() => setActive(0), [q]);

  const go = (row: Row) => {
    setOpen(false);
    setTerm("");
    onDone?.();
    if (row.kind === "page") void navigate({ to: row.to });
    else if (row.kind === "mission")
      void navigate({ to: "/history/$missionId", params: { missionId: row.missionId } });
    else if (row.kind === "alert")
      void (row.missionId
        ? navigate({ to: "/history/$missionId", params: { missionId: row.missionId } })
        : navigate({ to: "/alerts", search: { tab: "log" } }));
    else void navigate({ to: "/history", search: { q: term.trim() } });
  };

  const GROUPS: { key: Row["kind"]; label: string }[] = [
    { key: "page", label: q ? "Pages" : "Jump to" },
    { key: "mission", label: "Missions" },
    { key: "alert", label: "Alerts" },
    { key: "all", label: "" },
  ];

  return (
    <div ref={rootRef} className={`relative ${className ?? ""}`}>
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, rows.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (rows[active]) go(rows[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          }
        }}
        placeholder="Search pages, missions, alerts..."
        aria-label="Search pages, missions and alerts"
        className="rounded-xl border-border/70 bg-background/40 pr-14 pl-9"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 items-center rounded border border-border/80 bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground select-none sm:inline-flex">
        {isMac ? "⌘K" : "Ctrl+K"}
      </kbd>

      {open && (
        <div className="absolute z-50 mt-1 max-h-[70vh] w-full overflow-y-auto rounded-xl border border-border/70 bg-popover shadow-lg">
          {searching && (
            <div className="flex items-center gap-2 border-b border-border/40 px-3 py-1.5 text-xs text-muted-foreground">
              <RefreshCw className="h-3 w-3 animate-spin text-accent" />
              Searching missions and alerts…
            </div>
          )}
          {q && rows.length === 1 && !searching && (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              No pages, missions or alerts match.
            </p>
          )}
          {GROUPS.map((g) => {
            const groupRows = rows.filter((r) => r.kind === g.key);
            if (!groupRows.length) return null;
            return (
              <div key={g.key} className="border-b border-border/40 py-1 last:border-0">
                {g.label && (
                  <p className="px-3 pt-1.5 pb-1 text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                    {g.label}
                  </p>
                )}
                {groupRows.map((row) => {
                  const i = rows.indexOf(row);
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onMouseEnter={() => setActive(i)}
                      onClick={() => go(row)}
                      className={`flex w-full items-start gap-2 px-3 py-2 text-left text-sm ${
                        i === active ? "bg-accent/15 text-foreground" : "text-muted-foreground"
                      }`}
                    >
                      {row.kind === "all" ? (
                        <Search className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : row.kind === "mission" ? (
                        <Radar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      ) : row.kind === "alert" ? (
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                      ) : (
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{row.label}</span>
                        {"sub" in row && row.sub && (
                          <span className="block truncate text-xs text-muted-foreground">
                            {row.sub}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* Bell: the real active alerts                                         */
/* ================================================================== */

function useActiveAlerts() {
  const [alerts, setAlerts] = useState<ThreatAlert[]>([]);
  const load = useCallback(async () => {
    try {
      const { data } = await alertApi.list({ status: "active", limit: 20 });
      setAlerts(data.alerts);
    } catch {
      /* offline: the status badge shows it */
    }
  }, []);
  useEffect(() => {
    void load();
    const t = setInterval(load, 15000);
    window.addEventListener(ALERTS_CHANGED, load);
    window.addEventListener(MISSIONS_CHANGED, load);
    return () => {
      clearInterval(t);
      window.removeEventListener(ALERTS_CHANGED, load);
      window.removeEventListener(MISSIONS_CHANGED, load);
    };
  }, [load]);
  return alerts;
}

/** Top bar: search, system status, active-alert bell, settings and account. */
export function Navbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { user, userEmail, backendStatus, health, signOut } = useAppStore();
  const navigate = useNavigate();
  const [mobileSearch, setMobileSearch] = useState(false);
  const alerts = useActiveAlerts();

  const server = backendStatus === "online";
  const db = server && health?.database === "connected";
  const ai = server && health?.ai?.status === "online";
  const allOk = server && db && ai;
  const statusValue = allOk
    ? "Online"
    : !server
      ? backendStatus === "connecting"
        ? "…"
        : "Offline"
      : !db
        ? "DB down"
        : "AI down";

  const ackAll = async () => {
    try {
      await alertApi.acknowledgeAll();
      notifyAlertsChanged();
    } catch {
      /* the alert page shows errors */
    }
  };

  const openAlert = (a: ThreatAlert) =>
    a.missionId
      ? navigate({ to: "/history/$missionId", params: { missionId: a.missionId } })
      : navigate({ to: "/alerts", search: { tab: "log" } });

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="sticky top-0 z-30 border-b border-border/60 bg-card/90 px-3 backdrop-blur-md sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-2 sm:gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-xl lg:hidden"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <SiteSearch className="hidden min-w-0 flex-1 sm:block sm:max-w-md" />

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-xl sm:hidden"
            onClick={() => setMobileSearch((v) => !v)}
            aria-label="Search"
          >
            {mobileSearch ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="rounded-full" aria-label={`System status: ${statusValue}`}>
                <StatusBadge
                  tone={
                    allOk
                      ? "online"
                      : server || backendStatus === "connecting"
                        ? "warning"
                        : "critical"
                  }
                  label="System"
                  value={statusValue}
                  pulse={server}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60 rounded-2xl">
              <DropdownMenuLabel>System status</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {(
                [
                  ["Backend server", server],
                  ["Database", db],
                  [`AI service${health?.ai?.yoloe ? " (YOLOE)" : ""}`, ai],
                ] as const
              ).map(([label, ok]) => (
                <div key={label} className="flex items-center justify-between px-2 py-1.5 text-sm">
                  <span>{label}</span>
                  <span className={ok ? "text-emerald-600" : "text-destructive"}>
                    {ok ? "OK" : "Down"}
                  </span>
                </div>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings">Open settings</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative rounded-xl"
                aria-label={`Active alerts: ${alerts.length}`}
              >
                <Bell className="h-5 w-5" />
                {alerts.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 font-mono text-[10px] text-destructive-foreground">
                    {alerts.length > 9 ? "9+" : alerts.length}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 rounded-2xl p-0">
              <div className="flex items-center justify-between px-3 py-2">
                <span className="text-sm font-semibold">Active alerts</span>
                {alerts.length > 0 && (
                  <button
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
                    onClick={ackAll}
                  >
                    <CheckCheck className="h-3 w-3" /> Acknowledge all
                  </button>
                )}
              </div>
              <DropdownMenuSeparator className="m-0" />
              <div className="max-h-96 overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="px-3 py-8 text-center text-xs text-muted-foreground">
                    No active alerts — all clear.
                  </p>
                ) : (
                  alerts.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => void openAlert(a)}
                      className="flex w-full gap-2.5 border-b border-border/40 px-3 py-2.5 text-left last:border-0 hover:bg-muted/40"
                    >
                      <ShieldAlert
                        className="mt-0.5 h-4 w-4 shrink-0"
                        style={{ color: LEVEL_COLOR[a.level] }}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">
                          {a.primaryLabel}{" "}
                          <span
                            className="text-[10px] font-semibold uppercase"
                            style={{ color: LEVEL_COLOR[a.level] }}
                          >
                            {a.level}
                          </span>
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {countsText(a.counts)}
                          {a.cameraName ? ` · ${a.cameraName}` : ""}
                          {a.sightings > 1 ? ` · seen ${a.sightings}×` : ""}
                        </span>
                        <span className="mt-0.5 block font-mono text-[10px] text-muted-foreground">
                          {timeAgo(a.lastSeenAt ?? a.createdAt)}
                        </span>
                      </span>
                    </button>
                  ))
                )}
              </div>
              <DropdownMenuSeparator className="m-0" />
              <Link
                to="/alerts"
                search={{ tab: "log" }}
                className="block px-3 py-2 text-center text-xs text-muted-foreground hover:bg-muted/40"
              >
                Open alert log
              </Link>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="ghost" size="icon" className="hidden rounded-xl sm:inline-flex" asChild>
            <Link to="/settings" aria-label="Settings">
              <Settings2 className="h-5 w-5" />
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                aria-label="Account menu"
                className="shrink-0 rounded-full ring-offset-2 ring-offset-background transition-shadow outline-none hover:ring-2 hover:ring-accent/40 focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span
                  className="grid h-9 w-9 place-items-center rounded-full font-mono text-xs font-semibold text-primary-foreground"
                  style={{ background: "var(--gradient-primary)" }}
                >
                  {user.initials}
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-2xl">
              <DropdownMenuLabel className="leading-tight">
                <span className="block truncate text-sm font-bold">{user.name}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {userEmail || user.role}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/profile">Profile</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">Settings</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive"
                onSelect={() => {
                  clearAuthStorage();
                  signOut();
                  void navigate({ to: "/login", replace: true });
                }}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {mobileSearch && (
        <div className="mx-auto w-full max-w-[1440px] pb-2 sm:hidden">
          <SiteSearch autoFocus onDone={() => setMobileSearch(false)} className="w-full" />
        </div>
      )}
    </motion.header>
  );
}
