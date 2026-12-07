import { useEffect } from "react";
import { api } from "@/lib/api";
import { useAppStore } from "@/store/useAppStore";

/** Polls the backend /health endpoint and keeps global connection state in sync. */
export function useBackendHealth(intervalMs = 15000) {
  const setBackendHealth = useAppStore((s) => s.setBackendHealth);
  const setBackendStatus = useAppStore((s) => s.setBackendStatus);
  const endpoint = useAppStore((s) => s.settings.apiEndpoint);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      if (!cancelled) setBackendStatus("connecting");
      try {
        const res = await api.health();
        if (!cancelled) setBackendHealth(res.data ?? null);
      } catch {
        if (!cancelled) setBackendHealth(null);
      }
    };

    check();
    const id = setInterval(check, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [endpoint, intervalMs, setBackendHealth, setBackendStatus]);
}
