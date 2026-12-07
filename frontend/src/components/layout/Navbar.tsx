import { LogOut, Menu, Settings2 } from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { clearAuthStorage } from "@/lib/auth-token";
import { StatusBadge } from "@/components/ui-kit/StatusBadge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Top bar: real system status (server, database, AI) and the account menu. */
export function Navbar({ onOpenMobileNav }: { onOpenMobileNav: () => void }) {
  const { user, userEmail, backendStatus, health, signOut } = useAppStore();
  const navigate = useNavigate();

  const server = backendStatus === "online";
  const db = server && health?.database === "connected";
  const ai = server && health?.ai?.status === "online";

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="sticky top-0 z-30 border-b border-border/60 bg-card/90 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3 lg:px-8"
    >
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-2 sm:gap-3">
        <Button
          variant="ghost"
          size="icon"
          className="shrink-0 rounded-xl lg:hidden"
          onClick={onOpenMobileNav}
          aria-label="Open navigation"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <StatusBadge
            tone={server ? "online" : backendStatus === "connecting" ? "warning" : "critical"}
            label="Server"
            value={server ? "Online" : backendStatus === "connecting" ? "…" : "Offline"}
          />
          <StatusBadge
            tone={db ? "online" : "critical"}
            label="Database"
            value={db ? "OK" : "Down"}
            className="hidden sm:inline-flex"
          />
          <StatusBadge
            tone={ai ? "online" : "critical"}
            label="AI"
            value={ai ? (health?.ai?.yoloe ? "YOLOE" : "Online") : "Offline"}
            className="hidden sm:inline-flex"
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="flex items-center gap-2 rounded-2xl border border-border/70 px-2 py-1.5 text-left transition-colors hover:bg-accent/10"
                aria-label="Account menu"
              >
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl font-mono text-xs text-primary-foreground"
                  style={{ background: "var(--gradient-primary)" }}
                >
                  {user.initials}
                </span>
                <span className="hidden min-w-0 md:block">
                  <span className="block max-w-40 truncate text-sm font-bold">{user.name}</span>
                </span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 rounded-2xl">
              <DropdownMenuLabel className="truncate">{userEmail || user.name}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <Settings2 className="h-4 w-4" /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive"
                onSelect={() => {
                  clearAuthStorage();
                  signOut();
                  void navigate({ to: "/login", replace: true });
                }}
              >
                <LogOut className="h-4 w-4" /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </motion.header>
  );
}
