import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, Save, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api from "@/api/axios";
import { apiError } from "@/api/threat";
import { getAuthToken } from "@/lib/auth-token";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings | Madukkarai Animal Threat Watch" },
      { name: "description", content: "Account, password and system status." },
    ],
  }),
  component: SettingsPage,
});

const auth = () => ({ Authorization: `Bearer ${getAuthToken() ?? ""}` });

function SettingsPage() {
  const user = useAppStore((s) => s.user);
  const setUserName = useAppStore((s) => s.setUserName);
  const userEmail = useAppStore((s) => s.userEmail);
  const setUserEmail = useAppStore((s) => s.setUserEmail);
  const backendStatus = useAppStore((s) => s.backendStatus);
  const health = useAppStore((s) => s.health);

  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(userEmail);
  const [savingEmail, setSavingEmail] = useState(false);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    api
      .get<{ user: { email: string } }>("/auth/profile", { headers: auth() })
      .then(({ data }) => {
        setEmail(data.user.email);
        setUserEmail(data.user.email);
      })
      .catch(() => {});
  }, [setUserEmail]);

  const saveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEmail(true);
    try {
      const { data } = await api.put<{ user: { email: string } }>(
        "/auth/profile",
        { email: email.trim() },
        { headers: auth() },
      );
      setUserEmail(data.user.email);
      toast.success("Email saved");
    } catch (err) {
      toast.error(apiError(err, "Could not save email"));
    } finally {
      setSavingEmail(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next.length < 10) return toast.error("New password must be at least 10 characters.");
    if (next !== confirm) return toast.error("New password and confirmation do not match.");
    setSavingPw(true);
    try {
      await api.put(
        "/auth/change-password",
        { oldPassword: current, newPassword: next },
        { headers: auth() },
      );
      setCurrent("");
      setNext("");
      setConfirm("");
      toast.success("Password changed");
    } catch (err) {
      toast.error(apiError(err, "Could not change password"));
    } finally {
      setSavingPw(false);
    }
  };

  const server = backendStatus === "online";
  const status: [string, boolean, string][] = [
    [
      "Server (backend)",
      server,
      server ? "Online" : "Offline — start it with npm run dev in backend/",
    ],
    [
      "Database (MongoDB)",
      server && health?.database === "connected",
      server && health?.database === "connected" ? "Connected" : "Not connected — start MongoDB",
    ],
    [
      "AI service",
      server && health?.ai?.status === "online",
      server && health?.ai?.status === "online"
        ? `Online${health.ai.yoloe ? " · YOLOE ready" : " · YOLOE not enabled"}`
        : "Offline — start the AI service on port 8000",
    ],
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings"
        description="Your account, and whether every part of the system is running."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Account">
          <div className="space-y-4">
            <form
              className="space-y-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                setUserName(name);
                toast.success("Name saved");
              }}
            >
              <Label htmlFor="name">Display name (this device)</Label>
              <div className="flex gap-2">
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-xl"
                  maxLength={60}
                />
                <Button type="submit" variant="outline" className="rounded-xl">
                  <UserRound className="h-4 w-4" /> Save
                </Button>
              </div>
            </form>
            <form className="space-y-1.5" onSubmit={saveEmail}>
              <Label htmlFor="email">Login email</Label>
              <div className="flex gap-2">
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-xl"
                  required
                />
                <Button
                  type="submit"
                  variant="outline"
                  className="rounded-xl"
                  disabled={savingEmail}
                >
                  <Save className="h-4 w-4" /> Save
                </Button>
              </div>
            </form>
          </div>
        </Panel>

        <Panel title="Change password">
          <form className="space-y-3" onSubmit={changePassword}>
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current password</Label>
              <Input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                className="rounded-xl"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pw-new">New password (10+ characters)</Label>
                <Input
                  id="pw-new"
                  type="password"
                  autoComplete="new-password"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pw-confirm">Repeat new password</Label>
                <Input
                  id="pw-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>
            </div>
            <Button type="submit" className="rounded-xl" disabled={savingPw}>
              <KeyRound className="h-4 w-4" /> Change password
            </Button>
          </form>
        </Panel>

        <Panel title="System status" subtitle="Checked every 15 seconds">
          <ul className="space-y-2 text-sm">
            {status.map(([label, ok, text]) => (
              <li
                key={label}
                className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span
                    className={cn("h-2.5 w-2.5 rounded-full", ok ? "bg-success" : "bg-destructive")}
                  />
                  {label}
                </span>
                <span className="text-right text-xs text-muted-foreground">{text}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
