import axios from "axios";

export const DEFAULT_API_BASE_URL = "http://localhost:5000/api";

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