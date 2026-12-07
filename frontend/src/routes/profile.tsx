import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { KeyRound, Loader2, Save, UserRound } from "lucide-react";
import axios from "axios";
import { Panel, PageHeader } from "@/components/ui-kit/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/store/useAppStore";
import {
  getProfile,
  updateProfile,
  changePassword,
} from "@/api/profile";
import { toast } from "sonner";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Operator Profile | ASTROX AI" },
      {
        name: "description",
        content:
          "View and update your ASTROX operator email and change your account password.",
      },
      { property: "og:title", content: "Operator Profile | ASTROX AI" },
      {
        property: "og:description",
        content: "Manage your ASTROX operator account email and password.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

function errorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: string; message?: string } | undefined;
    return data?.detail ?? data?.message ?? err.message ?? fallback;
  }
  return fallback;
}

type Feedback = { tone: "success" | "error"; text: string } | null;

function FeedbackNote({ feedback }: { feedback: Feedback }) {
  if (!feedback) return null;
  return (
    <p
      role="status"
      className={
        feedback.tone === "success"
          ? "rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-semibold text-foreground"
          : "rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"
      }
    >
      {feedback.text}
    </p>
  );
}

function ProfilePage() {
  const user = useAppStore((s) => s.user);
  const userEmail = useAppStore((s) => s.userEmail);
  const setUserEmail = useAppStore((s) => s.setUserEmail);

  const [email, setEmail] = useState(userEmail);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<Feedback>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<Feedback>(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await getProfile();

        setEmail(res.data.user.email);

        setUserEmail(res.data.user.email);
      } catch (err) {
        console.error(err);
      }
    }

    loadProfile();
  }, [setUserEmail]);

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    const value = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(value)) {
      setProfileMsg({ tone: "error", text: "Enter a valid email address." });
      return;
    }
    setSavingProfile(true);
    try {
      const res = await updateProfile({
        email: value,
      });
      const saved = res.data.user.email;
      setUserEmail(saved);
      setProfileMsg({ tone: "success", text: "Profile updated successfully." });
      toast.success("Profile updated");
    } catch (err) {
      const text = errorMessage(err, "Could not update profile. Check the backend connection.");
      setProfileMsg({ tone: "error", text });
      toast.error(text);
    } finally {
      setSavingProfile(false);
    }
  }

  async function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMsg(null);
    if (!currentPassword) {
      setPasswordMsg({ tone: "error", text: "Enter your current password." });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordMsg({ tone: "error", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordMsg({ tone: "error", text: "New password must differ from the current one." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ tone: "error", text: "New password and confirmation do not match." });
      return;
    }
    setSavingPassword(true);
    try {
      await changePassword({
        oldPassword: currentPassword,
        newPassword: newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg({ tone: "success", text: "Password changed successfully." });
      toast.success("Password changed");
    } catch (err) {
      const text = errorMessage(err, "Could not change password. Check the backend connection.");
      setPasswordMsg({ tone: "error", text });
      toast.error(text);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Profile"
        description="Manage your operator account details and credentials."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Account details" subtitle="Update the email linked to this operator account.">
          <div className="mb-4 flex items-center gap-3">
            <span
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-sm text-primary-foreground"
              style={{ background: "var(--gradient-primary)" }}
            >
              {user.initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{user.name}</p>
              <p className="truncate text-xs font-semibold text-muted-foreground">{user.role}</p>
            </div>
          </div>

          <form onSubmit={onSaveProfile} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email address</Label>
              <Input
                id="profile-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@astrox.ai"
                className="rounded-xl"
                disabled={savingProfile}
              />
            </div>
            <FeedbackNote feedback={profileMsg} />
            <Button type="submit" className="w-full rounded-xl sm:w-auto" disabled={savingProfile}>
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savingProfile ? "Saving…" : "Save changes"}
            </Button>
          </form>
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" /> Change password
            </span>
          }
          subtitle="Use at least 8 characters for your new password."
        >
          <form onSubmit={onChangePassword} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="current-password">Current password</Label>
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="rounded-xl"
                disabled={savingPassword}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-xl"
                disabled={savingPassword}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm new password</Label>
              <Input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="rounded-xl"
                disabled={savingPassword}
              />
            </div>
            <FeedbackNote feedback={passwordMsg} />
            <Button type="submit" className="w-full rounded-xl sm:w-auto" disabled={savingPassword}>
              {savingPassword ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserRound className="h-4 w-4" />
              )}
              {savingPassword ? "Updating…" : "Update password"}
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}