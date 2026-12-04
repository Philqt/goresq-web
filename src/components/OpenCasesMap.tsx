"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { incidentLat, incidentLng, type Incident } from "@/lib/types";
import { googleMapsNavigateUrl, wazeNavigateUrl } from "@/lib/navigate";

type Props = {
  incidents: Incident[];
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function mapAlive(map: L.Map | null): map is L.Map {
  return Boolean(map && map.getContainer()?.isConnected);
}

export function OpenCasesMap({ incidents }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [6.948, 124.8819],
      zoom: 10,
    });
    mapRef.current = map;
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);

    const resize = () => {
      if (mapAlive(map)) map.invalidateSize();
    };
    const timer = window.setTimeout(resize, 80);
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      mapRef.current = null;
      layerRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!mapAlive(map) || !layer) return;

    layer.clearLayers();
    const points: L.LatLngExpression[] = [];

    incidents.forEach((incident) => {
      const lat = incidentLat(incident);
      const lng = incidentLng(incident);
      if (lat == null || lng == null) return;
      points.push([lat, lng]);
      const color =
        incident.status === "responding"
          ? "#f59e0b"
          : incident.status === "resolved"
            ? "#10b981"
            : "#ef4444";
      const maps = googleMapsNavigateUrl(lat, lng);
      const waze = wazeNavigateUrl(lat, lng);
      L.circleMarker([lat, lng], {
        radius: 9,
        color,
        fillColor: color,
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindPopup(
          `<strong>${escapeHtml(incident.incident_type || "Incident")}</strong><br/>${escapeHtml(
            (incident.status || "").toUpperCase(),
          )}<br/>${escapeHtml(incident.description || "")}<br/><br/>
          <a href="${maps}" target="_blank" rel="noreferrer">Google Maps</a> ·
          <a href="${waze}" target="_blank" rel="noreferrer">Waze</a>`,
        )
        .addTo(layer);
    });

    if (points.length > 0 && mapAlive(map)) {
      try {
        map.fitBounds(L.latLngBounds(points), { padding: [28, 28], maxZoom: 14 });
      } catch {
        /* map pane not ready */
      }
    }
  }, [incidents]);

  return <div ref={containerRef} className="h-[520px] w-full rounded-2xl" />;
}
