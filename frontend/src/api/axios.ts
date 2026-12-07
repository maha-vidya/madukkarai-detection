import axios from "axios";

// Cloud build: set VITE_API_BASE_URL=/api (nginx proxies it to the backend).
export const DEFAULT_API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:5000/api";

const api = axios.create({
  baseURL: DEFAULT_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

export function setApiBaseUrl(url: string) {
  api.defaults.baseURL = url;
}

export default api;
