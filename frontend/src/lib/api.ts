import axios from "axios";
import { getAuthToken } from "./auth-token";

/**
 * Centralized API service for the ASTROX AI backend (FastAPI + YOLO11).
 * Base URL is configurable through VITE_API_BASE_URL.
 */
// Paths below already start with /api, so strip it from VITE_API_BASE_URL
// (cloud build sets "/api" -> same origin; nginx proxies /api to the backend).
export const DEFAULT_API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:5000/api"
).replace(/\/api\/?$/, "");

/** Mutable at runtime — Settings can point the app at a different backend. */
export const API_BASE_URL = DEFAULT_API_BASE_URL;

export const apiClient = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

/** Update the base URL used by every API call app-wide. */
export function setApiBaseUrl(url: string) {
  apiClient.defaults.baseURL = url;
}

export function getApiBaseUrl() {
  return (apiClient.defaults.baseURL as string) ?? DEFAULT_API_BASE_URL;
}

/** Attach the JWT stored in localStorage to every request. */
apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) config.headers.set?.("Authorization", `Bearer ${token}`);
  return config;
});

export interface ProfileResponse {
  email?: string;
  name?: string;
}

export interface Detection {
  id: string;
  className: string;
  confidence: number;
  time: string;
  bbox: [number, number, number, number];
  color: string;
}

export interface HealthResponse {
  status: string;
  model: string;
  device: string;
  gpu_usage?: number;
  fps?: number;
}

export const api = {
  health: () => apiClient.get<HealthResponse>("/api/health", { timeout: 5000 }),
  detectImage: (file: File) => {
    const form = new FormData();
    form.append("file", file);

    return apiClient.post("/api/detection/image", form, {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    });
  },
  detectVideo: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return apiClient.post("/detect/video", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  startWebcam: () => apiClient.get("/webcam/start"),
  stopWebcam: () => apiClient.get("/webcam/stop"),
  getDetections: (params?: Record<string, unknown>) => apiClient.get("/detections", { params }),
  getAnalytics: (range: string) => apiClient.get("/analytics", { params: { range } }),
  getSettings: () => apiClient.get("/settings"),
  saveSettings: (payload: unknown) => apiClient.post("/settings", payload),
  updateProfile: (payload: { email: string; name?: string }) =>
    apiClient.put<ProfileResponse>("/api/auth/profile", payload),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    apiClient.put("/api/auth/change-password", payload),
};
