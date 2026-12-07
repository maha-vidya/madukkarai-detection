import { useEffect, useState, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { Sidebar } from "./Sidebar";
import { Navbar } from "./Navbar";
import { useBackendHealth } from "@/hooks/useBackendHealth";
import { useAppStore } from "@/store/useAppStore";
import { AlertWatcher } from "@/components/threat/AlertWatcher";
import { applyTheme, readPrefs } from "@/lib/prefs";

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileNav, setMobileNav] = useState(false);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const authenticated = useAppStore((s) => s.authenticated);
  const authReady = useAppStore((s) => s.authReady);
  const hydrateAuth = useAppStore((s) => s.hydrateAuth);
  // Routes that render without a session.
  const PUBLIC_ROUTES = ["/login"];
  const isPublicRoute = PUBLIC_ROUTES.includes(pathname);

  useBackendHealth();

  useEffect(() => {
    hydrateAuth();
    applyTheme(readPrefs().theme);
  }, [hydrateAuth]);

  useEffect(() => {
    if (!authReady) return;
    if (!authenticated && !isPublicRoute) navigate({ to: "/login", replace: true });
    if (authenticated && pathname === "/login") navigate({ to: "/", replace: true });
  }, [authReady, authenticated, isPublicRoute, pathname, navigate]);

  if (isPublicRoute) return <>{children}</>;

  if (!authReady || !authenticated) {
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100]"
      >
        Skip to content
      </a>
      <div className="flex w-full">
        <div className="sticky top-0 hidden h-screen shrink-0 lg:block">
          <Sidebar />
        </div>

        <AnimatePresence>
          {mobileNav && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileNav(false)}
                className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm lg:hidden"
              />
              <motion.div
                initial={{ x: -300 }}
                animate={{ x: 0 }}
                exit={{ x: -300 }}
                transition={{ type: "spring", stiffness: 320, damping: 34 }}
                className="fixed inset-y-0 left-0 z-50 w-[264px] lg:hidden"
              >
                <Sidebar onNavigate={() => setMobileNav(false)} />
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <div className="grid-backdrop flex min-h-screen min-w-0 flex-1 flex-col">
          <Navbar onOpenMobileNav={() => setMobileNav(true)} />
          <AlertWatcher />
          <main
            id="main-content"
            className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-3 py-4 sm:px-6 sm:py-6 lg:px-8"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={pathname}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4 sm:space-y-6"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
      </div>
    </div>
  );
}
