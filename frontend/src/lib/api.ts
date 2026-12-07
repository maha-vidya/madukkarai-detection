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
  database?: "connected" | "disconnected";
  ai?: { status: "online" | "offline"; model?: string; yoloe?: boolean };
}

export const api = {
  health: () => apiClient.get<HealthResponse>("/api/health", { timeout: 5000 }),
};
