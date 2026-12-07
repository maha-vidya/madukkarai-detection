import api from "./axios";

export interface HealthResponse {
  status: string;
  model?: string;
  device?: string;
  gpu_usage?: number;
  fps?: number;
}

export const checkHealth = async () => {
  const response = await api.get<HealthResponse>("/health");
  return response;
};