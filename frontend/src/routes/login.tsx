import { loginUser } from "@/api/auth";
import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Radar, ShieldCheck, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Operator Sign In | ASTROX AI Drone Detection" },
      {
        name: "description",
        content:
          "Sign in to the ASTROX AI console to access live drone detection, monitoring and analytics.",
      },
      {
        property: "og:title",
        content: "Operator Sign In | ASTROX AI Drone Detection",
      },
      {
        property: "og:description",
        content:
          "Secure operator access to the ASTROX AI drone detection dashboard.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const signIn = useAppStore((s) => s.signIn);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    setError(null);

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);

    try {
      const data = await loginUser(email, password);

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      signIn(data.user.email);

      navigate({
        to: "/",
        replace: true,
      });
    } catch (error: any) {
      console.error("Login Error:", error);

      if (error.response) {
        setError(error.response.data?.message || "Backend Error");
      } else {
        setError(error.message || "Cannot connect to backend.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid-backdrop flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8"
      >
        <div className="flex items-center gap-3">
          <span
            className="grid h-11 w-11 place-items-center rounded-xl text-primary-foreground"
            style={{ background: "var(--gradient-primary)" }}
          >
            <Radar className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold">
              ASTROX AI
            </h1>

            <p className="truncate text-xs text-muted-foreground">
              Drone Detection Console
            </p>
          </div>
        </div>

        <p className="mt-6 text-sm text-muted-foreground">
          Sign in to open the mission dashboard.
        </p>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Operator email</Label>

            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="operator@astrox.ai"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>

            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Sign in
          </Button>
        </form>

        <div className="mt-5 flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Demo access only — credentials are validated in the browser and no account is created. Connect a backend to enable real authentication.
          </p>
        </div>
      </motion.div>
    </div>
  );
}