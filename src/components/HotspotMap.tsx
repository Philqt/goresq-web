"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Hotspot } from "@/lib/dss";

type Props = {
  hotspots: Hotspot[];
  center: { lat: number; lng: number };
  height?: number;
};

const STEPS = ["#9dc8f7", "#519ced", "#2370cd", "#0e3d7e"];

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : "&quot;",
  );
}

export function HotspotMap({ hotspots, center, height = 380 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const map = L.map(el, { center: [center.lat, center.lng], zoom: 11, scrollWheelZoom: false });
    mapRef.current = map;
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
      attribution: "&copy; OpenStreetMap &copy; CARTO",
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    const observer = new ResizeObserver(() => {
      if (map.getContainer()?.isConnected) map.invalidateSize();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      mapRef.current = null;
      layerRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const top = Math.max(1, ...hotspots.map((spot) => spot.count));
    const bounds: L.LatLngExpression[] = [];

    hotspots.forEach((spot, index) => {
      const ratio = spot.count / top;
      const color = STEPS[Math.min(STEPS.length - 1, Math.floor(ratio * STEPS.length))];
      bounds.push([spot.lat, spot.lng]);
      L.circle([spot.lat, spot.lng], {
        radius: 250 + ratio * 900,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.55,
      })
        .bindPopup(
          `<strong>Hotspot #${index + 1}</strong><br/>${spot.count} incident${spot.count === 1 ? "" : "s"}<br/>Most common: ${escapeHtml(spot.topType)}`,
        )
        .addTo(layer);
      if (index < 5) {
        L.marker([spot.lat, spot.lng], {
          icon: L.divIcon({
            className: "",
            html: `<div style="background:#0f172a;color:#fff;font:800 11px/1 system-ui;padding:4px 7px;border-radius:999px;box-shadow:0 4px 10px rgba(0,0,0,.25);white-space:nowrap">#${index + 1} · ${spot.count}</div>`,
            iconAnchor: [18, 10],
          }),
        }).addTo(layer);
      }
    });

    if (bounds.length > 0) {
      try {
        map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 14 });
      } catch {
        /* map not ready */
      }
    }
  }, [hotspots]);

  return <div ref={containerRef} style={{ height }} className="w-full rounded-2xl" />;
}
