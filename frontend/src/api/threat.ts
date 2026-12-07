import api from "./axios";
import { getAuthToken } from "@/lib/auth-token";

export type ThreatLevel = "low" | "medium" | "high" | "critical";

export interface ThreatDef {
  key: string;
  label: string;
  level: ThreatLevel;
  minConfidence: number;
  prompts: string[];
}

export interface ThreatConfig {
  threats: ThreatDef[];
}

export interface NotificationChannels {
  email: boolean;
  sms: boolean;
  whatsapp: boolean;
  minLevel: ThreatLevel;
  cooldownMinutes: number;
}

export interface ClassifiedDetection {
  className: string;
  confidence: number;
  bbox: number[];
  isThreat: boolean;
  threatKey: string | null;
  threatLabel: string | null;
  level: ThreatLevel | null;
}

export interface ThreatDetectResponse {
  success: boolean;
  threat: {
    level: ThreatLevel;
    primaryThreat: string;
    primaryLabel: string;
    counts: Record<string, number>;
  } | null;
  alertId: string | null;
  /** Live mode: this frame was added to an existing alert as another sighting. */
  merged?: boolean;
  detections: ClassifiedDetection[];
  prompt: string[];
  frame: { w?: number; h?: number };
  engine: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Camera {
  _id: string;
  name: string;
  description: string;
  type: "drone" | "fixed" | "thermal" | "other";
  location: LatLng;
  active: boolean;
}

export interface AlertNotification {
  channel: "email" | "sms" | "whatsapp";
  status: "sent" | "failed" | "skipped";
  detail?: string;
  at: string;
}

export interface ThreatAlert {
  id: string;
  level: ThreatLevel;
  primaryThreat: string;
  primaryLabel: string;
  counts: Record<string, number>;
  detections: ClassifiedDetection[];
  source: "upload" | "live" | "ingest";
  sightings: number;
  lastSeenAt: string;
  cameraId: string | null;
  cameraName: string;
  location: LatLng | null;
  hasImage: boolean;
  imageWidth?: number;
  imageHeight?: number;
  status: "active" | "acknowledged";
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  note?: string;
  notifications: AlertNotification[];
  createdAt: string;
}

export interface AlertStats {
  active: number;
  today: number;
  total: number;
  activeByLevel: Partial<Record<ThreatLevel, number>>;
  last7DaysByAnimal: Record<string, number>;
  last7DaysPerDay: { date: string; count: number }[];
}

const auth = () => ({ Authorization: `Bearer ${getAuthToken() ?? ""}` });

/** Error message from a failed API call, for toasts: says *why* it failed. */
export const apiError = (e: unknown, fallback = "Request failed") => {
  const err = e as {
    code?: string;
    response?: { status?: number; data?: { message?: string } };
  };
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === "ECONNABORTED") return `${fallback}: the server took too long to answer.`;
  if (!err?.response) {
    return `${fallback}: cannot reach the server at ${api.defaults.baseURL}. Is the backend running?`;
  }
  return `${fallback} (HTTP ${err.response.status}).`;
};

export const threatApi = {
  /** `classes`: exactly what YOLOE should search ("elephant, tiger"). Empty = standard model. */
  detect: (
    file: File,
    opts: { cameraId?: string; classes?: string; live?: boolean; signal?: AbortSignal } = {},
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (opts.cameraId) form.append("cameraId", opts.cameraId);
    if (opts.classes?.trim()) form.append("classes", opts.classes.trim());
    if (opts.live) form.append("mode", "live");
    return api.post<ThreatDetectResponse>("/threat/detect", form, {
      headers: { ...auth(), "Content-Type": "multipart/form-data" },
      timeout: 130000, // the first YOLOE call loads the model
      signal: opts.signal,
    });
  },
  getConfig: () =>
    api.get<{
      config: ThreatConfig;
      levels: ThreatLevel[];
      notifications: NotificationChannels;
      defaultSearch: string;
    }>("/threat/config", { headers: auth() }),
  saveConfig: (config: ThreatConfig) =>
    api.put<{ config: ThreatConfig; warning?: string }>("/threat/config", config, {
      headers: auth(),
    }),
};

export const alertApi = {
  list: (
    params: {
      status?: string;
      level?: string;
      camera?: string;
      since?: string;
      limit?: number;
    } = {},
  ) => api.get<{ alerts: ThreatAlert[] }>("/alerts", { params, headers: auth() }),
  stats: () => api.get<AlertStats & { success: boolean }>("/alerts/stats", { headers: auth() }),
  acknowledge: (id: string, note?: string) =>
    api.patch<{ alert: ThreatAlert }>(
      `/alerts/${id}/acknowledge`,
      note === undefined ? {} : { note },
      {
        headers: auth(),
      },
    ),
  acknowledgeAll: () =>
    api.post<{ acknowledged: number }>("/alerts/acknowledge-all", {}, { headers: auth() }),
  /** Evidence photo as an object URL (the endpoint needs the auth header, so no plain <img src>). */
  imageUrl: async (id: string) => {
    const res = await api.get(`/alerts/${id}/image`, { headers: auth(), responseType: "blob" });
    return URL.createObjectURL(res.data as Blob);
  },
};

export const cameraApi = {
  list: () => api.get<{ cameras: Camera[]; mapCenter: LatLng }>("/cameras", { headers: auth() }),
  create: (c: Omit<Camera, "_id">) =>
    api.post<{ camera: Camera }>("/cameras", c, { headers: auth() }),
  update: (id: string, c: Partial<Omit<Camera, "_id">>) =>
    api.put<{ camera: Camera }>(`/cameras/${id}`, c, { headers: auth() }),
  remove: (id: string) => api.delete(`/cameras/${id}`, { headers: auth() }),
};

export interface StreamFeed {
  name: "drone" | "push";
  label: string;
  ready: boolean;
  readers: number;
}

export const streamApi = {
  feeds: () =>
    api.get<{
      mediamtx: "online" | "offline";
      feeds: StreamFeed[];
      droneUrl: string;
      pushPath: string;
    }>("/stream/feeds", { headers: auth() }),
  setDroneUrl: (url: string) =>
    api.put<{ droneUrl: string; warning?: string }>("/stream/drone", { url }, { headers: auth() }),
  /** URL for the WHEP handshake (POST SDP offer, get SDP answer). */
  whepUrl: (feed: string) =>
    `${String(api.defaults.baseURL).replace(/\/+$/, "")}/stream/whep/${encodeURIComponent(feed)}`,
};
