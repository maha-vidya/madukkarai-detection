import { Link, useRouterState } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart3,
  BellRing,
  ChevronLeft,
  Gauge,
  History,
  Image as ImageIcon,
  Settings,
  UserRound,
  Video,
  Webcam,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";

export const navItems = [
  { to: "/", label: "Dashboard", icon: Gauge },
  { to: "/webcam", label: "Live Drone / Webcam", icon: Webcam },
  { to: "/image-detection", label: "Image Detection", icon: ImageIcon },
  { to: "/video-detection", label: "Video Detection", icon: Video },
  { to: "/history", label: "Mission Report", icon: History },
  { to: "/alerts", label: "Alert Rules", icon: BellRing },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, to: string): boolean {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggle = useAppStore((s) => s.toggleSidebar);
  const pathname = useRouterState({ select: (r) => r.location.pathname });

  return (
    <motion.aside
      animate={{ width: collapsed ? 84 : 264 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-full w-full flex-col overflow-hidden border-r border-border/60 bg-sidebar"
    >
      <div className="flex h-16 items-center gap-3 border-b border-border/60 px-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg p-1 text-primary-foreground overflow-hidden">
          <img src="/favicon.ico" alt="ASTROX Logo" className="h-full w-full object-contain" />
        </span>
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              className="min-w-0"
            >
              <p className="truncate text-sm font-bold tracking-[0.18em]">MADUKKARAI</p>
              <p className="truncate text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
                Animal Threat Watch
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const active = isActive(pathname, item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              title={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-primary/12 font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  className="absolute inset-y-1 left-0 w-1 rounded-full"
                  style={{ background: "var(--gradient-primary)" }}
                />
              )}
              <item.icon className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border/60 p-3">
        {!collapsed && (
          <p className="mb-2 px-1 text-[10px] tracking-[0.2em] text-muted-foreground uppercase">
            ASTROX · AI Detection
          </p>
        )}
        <button
          onClick={toggle}
          className="hidden w-full items-center justify-center gap-2 rounded-lg border border-border/70 px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground lg:flex"
        >
          <ChevronLeft className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")} />
          {!collapsed && "Collapse"}
        </button>
      </div>
    </motion.aside>
  );
}
