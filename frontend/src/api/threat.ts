import api from "./axios";
import { getAuthToken } from "@/lib/auth-token";

export type ThreatLevel = "low" | "medium" | "high" | "critical";

export interface ThreatDef {
  key: string;
  label: string;
  level: ThreatLevel;
  minConfidence: number;
  /** Alert only when at least this many of the animal are in one frame. */
  minCount: number;
  /** Switched-off rules are not searched for at all. */
  enabled: boolean;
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
  missionId: string | null;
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
  missionId: string | null;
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
  /** YOLOE searches only the fixed threat animals (set on the server). */
  detect: (
    file: File,
    opts: {
      cameraId?: string;
      live?: boolean;
      missionId?: string;
      signal?: AbortSignal;
    } = {},
  ) => {
    const form = new FormData();
    form.append("file", file);
    if (opts.missionId) form.append("missionId", opts.missionId);
    if (opts.cameraId) form.append("cameraId", opts.cameraId);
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
      searchClasses: string[];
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

export type MissionSource = "drone" | "webcam" | "video" | "image";

export interface Mission {
  id: string;
  name: string;
  source: MissionSource;
  status: "active" | "ended";
  classes: string[];
  cameraId: string | null;
  cameraName: string;
  mediaName: string;
  startedAt: string;
  endedAt: string | null;
  lastFrameAt: string | null;
  framesScanned: number;
  threatFrames: number;
  detections: number;
  objects: Record<string, number>;
  alertCount: number;
  topLevel: ThreatLevel | null;
  createdBy: string;
  /** Video missions only: length of the video and how much of it was scanned. */
  mediaDuration: number | null;
  coveredSeconds: number | null;
  skippedSeconds: number | null;
  /** Video missions only: true when the whole video was analysed; null otherwise. */
  completed: boolean | null;
}

export interface VideoCoverage {
  mediaDuration: number;
  coveredSeconds: number;
  skippedSeconds: number;
}

export type Range = "today" | "7d" | "30d" | "all";

export const SOURCE_LABEL: Record<MissionSource, string> = {
  drone: "Drone",
  webcam: "Webcam",
  video: "Video file",
  image: "Image",
};

export const missionApi = {
  list: (
    params: {
      source?: MissionSource | "";
      status?: string;
      range?: Range;
      q?: string;
      threats?: "1";
      page?: number;
      limit?: number;
    } = {},
  ) =>
    api.get<{ missions: Mission[]; total: number; page: number; pages: number }>("/missions", {
      params,
      headers: auth(),
    }),
  get: (id: string) =>
    api.get<{ mission: Mission; alerts: ThreatAlert[] }>(`/missions/${id}`, { headers: auth() }),
  start: (body: { source: MissionSource; name?: string; cameraId?: string; mediaName?: string }) =>
    api.post<{ mission: Mission }>("/missions", body, { headers: auth() }),
  end: (id: string, coverage?: VideoCoverage) =>
    api.post<{ mission: Mission }>(`/missions/${id}/end`, coverage ?? {}, { headers: auth() }),
  remove: (id: string) => api.delete(`/missions/${id}`, { headers: auth() }),
};

export interface AnalyticsDay {
  date: string;
  missions: number;
  frames: number;
  detections: number;
  alerts: number;
  low: number;
  medium: number;
  high: number;
  critical: number;
}

export interface Analytics {
  range: Range;
  source: MissionSource | "all";
  totals: {
    missions: number;
    frames: number;
    detections: number;
    threatFrames: number;
    alerts: number;
    sightings: number;
    activeAlerts: number;
  };
  perDay: AnalyticsDay[];
  bySource: Partial<Record<MissionSource, number>>;
  objects: { name: string; count: number }[];
  byAnimal: { key: string; label: string; alerts: number; sightings: number }[];
  byLevel: Record<ThreatLevel, number>;
  byCamera: { name: string; count: number }[];
  byHour: { hour: number; count: number }[];
}

export const analyticsApi = {
  get: (params: { range?: Range; source?: MissionSource | "all" } = {}) =>
    api.get<Analytics>("/analytics", { params, headers: auth() }),
};

/** Tell open pages (search, dashboard, report) that missions changed. */
export const MISSIONS_CHANGED = "threat-missions-changed";
export const notifyMissionsChanged = () => window.dispatchEvent(new Event(MISSIONS_CHANGED));
