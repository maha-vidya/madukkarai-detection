import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, LogOut, Save, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import api from "@/api/axios";
import { apiError } from "@/api/threat";
import { clearAuthStorage, getAuthToken } from "@/lib/auth-token";
import { useAppStore } from "@/store/useAppStore";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile | Madukkarai Animal Threat Watch" },
      { name: "description", content: "Operator identity, login email, password and session." },
    ],
  }),
  component: ProfilePage,
});

const auth = () => ({ Authorization: `Bearer ${getAuthToken() ?? ""}` });

function ProfilePage() {
  const user = useAppStore((s) => s.user);
  const setUserName = useAppStore((s) => s.setUserName);
  const userEmail = useAppStore((s) => s.userEmail);
  const setUserEmail = useAppStore((s) => s.setUserEmail);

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

  const signOut = useAppStore((s) => s.signOut);
  const navigate = useNavigate();
  const token = getAuthToken();
  let expires: Date | null = null;
  try {
    const exp = token ? (JSON.parse(atob(token.split(".")[1])) as { exp?: number }).exp : undefined;
    if (exp) expires = new Date(exp * 1000);
  } catch {
    /* not a JWT */
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Profile"
        description="Who is operating this console: name, login email, password and session."
      />

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Operator identity">
          <div className="mb-4 flex items-center gap-3">
            <span
              className="grid h-14 w-14 shrink-0 place-items-center rounded-full font-mono text-lg font-semibold text-primary-foreground"
              style={{ background: "var(--gradient-primary)" }}
            >
              {user.initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-bold">{user.name}</p>
              <p className="truncate text-sm text-muted-foreground">{userEmail || "—"}</p>
            </div>
          </div>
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

        <Panel title="Session">
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2">
              <span className="flex items-center gap-2 font-medium">
                <ShieldCheck className="h-4 w-4 text-success" /> Signed in
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {userEmail || "this device"}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2">
              <span className="font-medium">Session expires</span>
              <span className="text-xs text-muted-foreground">
                {expires
                  ? expires.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                  : "—"}
              </span>
            </li>
          </ul>
          <Button
            variant="outline"
            className="mt-3 rounded-xl text-destructive"
            onClick={() => {
              clearAuthStorage();
              signOut();
              void navigate({ to: "/login", replace: true });
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </Button>
        </Panel>
      </div>
    </div>
  );
}
