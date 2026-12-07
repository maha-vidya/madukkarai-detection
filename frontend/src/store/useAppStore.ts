import { create } from "zustand";
import type { Detection, HealthResponse } from "@/lib/api";
import { DEFAULT_API_BASE_URL, setApiBaseUrl } from "@/lib/api";

export type BackendStatus = "online" | "offline" | "connecting";
export type CameraStatus = "idle" | "streaming" | "error";

export interface BackendTelemetry {
  model: string | null;
  device: string | null;
  gpuUsage: number | null;
  fps: number | null;
}

export interface AppSettings {
  modelVersion: string;
  device: string;
  confidence: number;
  iou: number;
  imageResolution: string;
  videoResolution: string;
  apiEndpoint: string;
  language: string;
  desktopNotifications: boolean;
  soundAlerts: boolean;
  emailReports: boolean;
  camera: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  level: "info" | "success" | "warning" | "critical";
  read?: boolean;
}

export const defaultSettings: AppSettings = {
  modelVersion: "YOLO11-x",
  device: "CUDA:0",
  confidence: 0.45,
  iou: 0.5,
  imageResolution: "1280x720",
  videoResolution: "1920x1080",
  apiEndpoint: DEFAULT_API_BASE_URL,
  language: "English",
  desktopNotifications: true,
  soundAlerts: false,
  emailReports: true,
  camera: "Front Turret Cam",
};

interface AppState {
  authenticated: boolean;
  authReady: boolean;
  hydrateAuth: () => void;
  signIn: (email: string) => void;
  signOut: () => void;
  user: { name: string; role: string; initials: string };
  setUserName: (name: string) => void;
  userEmail: string;
  setUserEmail: (email: string) => void;
  backendStatus: BackendStatus;
  backendTelemetry: BackendTelemetry;
  /** Last /api/health answer (null while offline). */
  health: HealthResponse | null;
  setBackendStatus: (s: BackendStatus) => void;
  setBackendHealth: (h: HealthResponse | null) => void;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  setCameraStatus: (s: CameraStatus, error?: string | null) => void;
  theme: "dark" | "light";
  sidebarCollapsed: boolean;
  cameraActive: boolean;
  detectionPaused: boolean;
  detections: Detection[];
  notifications: AppNotification[];
  settings: AppSettings;
  toggleTheme: () => void;
  setTheme: (t: "dark" | "light") => void;
  toggleSidebar: () => void;
  setCameraActive: (v: boolean) => void;
  setDetectionPaused: (v: boolean) => void;
  setDetections: (d: Detection[]) => void;
  addDetections: (d: Detection[]) => void;
  clearDetections: () => void;
  markNotificationsRead: () => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
}

const AUTH_KEY = "astrox.auth";

function initialsOf(name: string) {
  return (
    name
      .split(/\s+/)
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "OP"
  );
}

export const useAppStore = create<AppState>((set) => ({
  authenticated: false,
  authReady: false,
  hydrateAuth: () =>
    set(() => {
      if (typeof window === "undefined") return { authReady: true };
      try {
        const raw = window.localStorage.getItem(AUTH_KEY);
        if (!raw) return { authReady: true };
        const parsed = JSON.parse(raw) as { name?: string; email?: string };
        const name = parsed?.name?.trim() || "Operator";
        return {
          authReady: true,
          authenticated: true,
          userEmail: parsed?.email ?? "",
          user: { name, role: "Console user", initials: initialsOf(name) },
        };
      } catch {
        return { authReady: true };
      }
    }),
  signIn: (email) =>
    set(() => {
      const name =
        email
          .split("@")[0]
          ?.replace(/[._-]+/g, " ")
          .trim() || "Operator";
      const pretty = name.replace(/\b\w/g, (c) => c.toUpperCase());
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AUTH_KEY, JSON.stringify({ name: pretty, email }));
      }
      return {
        authenticated: true,
        authReady: true,
        userEmail: email,
        user: { name: pretty, role: "Console user", initials: initialsOf(pretty) },
      };
    }),
  signOut: () =>
    set(() => {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(AUTH_KEY);
        window.localStorage.removeItem("token");
        window.localStorage.removeItem("user");
      }

      return {
        authenticated: false,
        authReady: true,
        userEmail: "",
        user: {
          name: "Operator",
          role: "Console user",
          initials: "OP",
        },
      };
    }),
  user: { name: "Operator", role: "Console user", initials: "OP" },
  userEmail: "",
  setUserEmail: (email) =>
    set(() => {
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(AUTH_KEY);
          const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
          window.localStorage.setItem(AUTH_KEY, JSON.stringify({ ...parsed, email }));
        } catch {
          window.localStorage.setItem(AUTH_KEY, JSON.stringify({ email }));
        }
      }
      return { userEmail: email };
    }),
  setUserName: (name) =>
    set(() => {
      const trimmed = name.trim() || "Operator";
      const initials = initialsOf(trimmed);
      if (typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(AUTH_KEY);
          const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
          window.localStorage.setItem(AUTH_KEY, JSON.stringify({ ...parsed, name: trimmed }));
        } catch {
          window.localStorage.setItem(AUTH_KEY, JSON.stringify({ name: trimmed }));
        }
      }
      return { user: { name: trimmed, role: "Console user", initials } };
    }),
  backendStatus: "connecting",
  health: null,
  backendTelemetry: { model: null, device: null, gpuUsage: null, fps: null },
  setBackendStatus: (backendStatus) => set({ backendStatus }),
  setBackendHealth: (h) =>
    set(
      h
        ? {
            health: h,
            backendStatus: "online",
            backendTelemetry: {
              model: h.model ?? null,
              device: h.device ?? null,
              gpuUsage: typeof h.gpu_usage === "number" ? h.gpu_usage : null,
              fps: typeof h.fps === "number" ? h.fps : null,
            },
          }
        : {
            health: null,
            backendStatus: "offline",
            backendTelemetry: { model: null, device: null, gpuUsage: null, fps: null },
          },
    ),
  cameraStatus: "idle",
  cameraError: null,
  setCameraStatus: (cameraStatus, cameraError = null) => set({ cameraStatus, cameraError }),
  theme: "light",
  sidebarCollapsed: false,
  cameraActive: false,
  detectionPaused: false,
  detections: [],
  notifications: [
    {
      id: "n1",
      title: "Hostile UAV detected",
      body: "Sector 4 — confidence 0.94",
      time: "2 min ago",
      level: "critical",
    },
    {
      id: "n2",
      title: "Model warm-up complete",
      body: "YOLO11-x loaded on CUDA:0",
      time: "18 min ago",
      level: "success",
    },
    {
      id: "n3",
      title: "GPU temperature rising",
      body: "74°C — throttle threshold 84°C",
      time: "42 min ago",
      level: "warning",
    },
  ],
  settings: defaultSettings,
  toggleTheme: () => set((s) => ({ theme: s.theme === "dark" ? "light" : "dark" })),
  setTheme: (theme) => set({ theme }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCameraActive: (cameraActive) => set({ cameraActive }),
  setDetectionPaused: (detectionPaused) => set({ detectionPaused }),
  setDetections: (detections) => set({ detections }),
  addDetections: (d) => set((s) => ({ detections: [...d, ...s.detections].slice(0, 120) })),
  clearDetections: () => set({ detections: [] }),
  markNotificationsRead: () =>
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
  updateSettings: (patch) =>
    set((s) => {
      if (patch.apiEndpoint) setApiBaseUrl(patch.apiEndpoint);
      return { settings: { ...s.settings, ...patch } };
    }),
  resetSettings: () => {
    setApiBaseUrl(defaultSettings.apiEndpoint);
    set({ settings: defaultSettings });
  },
}));
