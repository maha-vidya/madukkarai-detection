import { useEffect, useRef } from "react";
import type { Map as LeafletMapType, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Camera, LatLng, ThreatAlert } from "@/api/threat";
import { LEVEL_COLOR, countsText, timeAgo } from "@/lib/threat-ui";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/**
 * Leaflet map of cameras and alerts. Leaflet touches `window`, so it is
 * imported inside an effect (client only) — safe with server rendering.
 * Tiles: OpenStreetMap (needs internet on the operator's browser).
 */
export function ThreatMap({
  center,
  cameras = [],
  alerts = [],
  picked,
  onPick,
  height = 420,
  zoom = 12,
}: {
  center: LatLng;
  cameras?: Camera[];
  alerts?: ThreatAlert[];
  picked?: LatLng | null;
  onPick?: (p: LatLng) => void;
  height?: number;
  zoom?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMapType | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const leaflet = (mod as unknown as { default?: typeof import("leaflet") }).default ?? mod;
      L.current = leaflet;
      const m = leaflet
        .map(el.current, { zoomControl: true })
        .setView([center.lat, center.lng], zoom);
      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        })
        .addTo(m);
      m.on("click", (e) =>
        pickRef.current?.({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }),
      );
      layer.current = leaflet.layerGroup().addTo(m);
      map.current = m;
      draw();
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = () => {
    const leaflet = L.current;
    const group = layer.current;
    if (!leaflet || !group) return;
    group.clearLayers();

    for (const c of cameras) {
      leaflet
        .circleMarker([c.location.lat, c.location.lng], {
          radius: 7,
          color: "#0f172a",
          weight: 2,
          fillColor: c.active ? "#22c55e" : "#94a3b8",
          fillOpacity: 1,
        })
        .bindTooltip(`📷 ${esc(c.name)}${c.active ? "" : " (inactive)"}`)
        .addTo(group);
    }

    for (const a of alerts) {
      if (!a.location) continue;
      const color = LEVEL_COLOR[a.level];
      leaflet
        .circleMarker([a.location.lat, a.location.lng], {
          radius: a.status === "active" ? 14 : 9,
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: a.status === "active" ? 0.45 : 0.15,
          className: a.status === "active" ? "threat-pulse" : undefined,
        })
        .bindPopup(
          `<b>${esc(a.primaryLabel)}</b> &middot; ${a.level.toUpperCase()}<br/>${esc(countsText(a.counts))}<br/>` +
            `${esc(a.cameraName || "Unknown camera")}<br/><small>${timeAgo(a.createdAt)} · ${a.status}</small>`,
        )
        .addTo(group);
    }

    if (picked) {
      leaflet
        .marker([picked.lat, picked.lng], {
          icon: leaflet.divIcon({
            className: "",
            html: '<div style="width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid white;box-shadow:0 0 0 2px #2563eb"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
        })
        .addTo(group);
    }
  };

  useEffect(draw, [cameras, alerts, picked]);

  return (
    <div
      ref={el}
      style={{ height }}
      className="z-0 w-full overflow-hidden rounded-xl border border-border/60"
    />
  );
}
