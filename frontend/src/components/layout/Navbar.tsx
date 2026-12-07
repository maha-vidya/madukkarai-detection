import { Bell, Menu, Search, Settings2 } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { clearAuthStorage } from "@/lib/auth-token";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Navbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const {
    notifications,
    markNotificationsRead,
    user,
    setUserName,
    backendStatus,
    backendTelemetry,
    signOut,
  } = useAppStore();
  const navigate = useNavigate();
  const unread = notifications.filter((n) => !n.read).length;
  const online = backendStatus === "online";
  const backendTone = online ? "online" : backendStatus === "connecting" ? "warning" : "critical";
  const backendLabelValue =
    backendStatus === "online"
      ? "Online"
      : backendStatus === "connecting"
        ? "Connecting"
        : "Offline";
  const dash = "--";

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="sticky top-0 z-30 border-b border-border/60 bg-card/90 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3 lg:px-8"
    >
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0 rounded-xl lg:hidden"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="relative ml-2 hidden w-64 shrink-0 2xl:block">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search detections…"
              className="rounded-xl border-border/70 bg-background/40 pl-9 font-semibold"
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <StatusBadge
            tone={backendTone}
            label="Backend"
            value={backendLabelValue}
            pulse={backendStatus !== "offline"}
            className="hidden sm:inline-flex"
          />
          <div className="hidden items-center gap-2 2xl:flex">
            <StatusBadge
              tone={online ? "online" : "idle"}
              label="Model"
              value={online ? (backendTelemetry.model ?? dash) : dash}
            />
            <StatusBadge
              tone={online ? "info" : "idle"}
              label="GPU"
              value={
                online && backendTelemetry.gpuUsage != null ? `${backendTelemetry.gpuUsage}%` : dash
              }
            />
            <StatusBadge
              tone={online ? "warning" : "idle"}
              label="FPS"
              value={
                online && backendTelemetry.fps != null ? backendTelemetry.fps.toFixed(1) : dash
              }
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative rounded-xl"
                onClick={markNotificationsRead}
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unread > 0 && (
                  <span className="absolute top-1.5 right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 font-mono text-[10px] text-destructive-foreground">
                    {unread}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 rounded-2xl">
              <DropdownMenuLabel>Notifications</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {notifications.map((n) => (
                <DropdownMenuItem key={n.id} className="flex-col items-start gap-0.5 rounded-xl">
                  <span className="text-sm font-medium">{n.title}</span>
                  <span className="text-xs text-muted-foreground">{n.body}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">{n.time}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="ghost" size="icon" className="hidden rounded-xl sm:inline-flex" asChild>
            <Link to="/settings" aria-label="Settings">
              <Settings2 className="h-5 w-5" />
            </Link>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-2xl border border-border/70 px-2 py-1.5 text-left transition-colors hover:bg-accent/10">
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl font-mono text-xs text-primary-foreground"
                  style={{ background: "var(--gradient-primary)" }}
                >
                  {user.initials}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <span className="block truncate text-sm font-bold">{user.name}</span>
                  <span className="block truncate text-xs font-semibold text-muted-foreground">
                    {user.role}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-2xl">
              <DropdownMenuLabel>{user.name}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={(e) => {
                  e.preventDefault();
                  const next = window.prompt("Operator name", user.name);
                  if (next !== null) setUserName(next);
                }}
              >
                Rename operator
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/profile">Profile</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/settings">Account settings</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive"
                onSelect={() => {
                  clearAuthStorage();
                  signOut();
                  navigate({ to: "/login", replace: true });
                }}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </motion.header>
  );
}
