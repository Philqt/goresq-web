"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Props = {
  lat: number | null;
  lng: number | null;
  centerLat: number;
  centerLng: number;
  onPick: (lat: number, lng: number) => void;
};

function mapAlive(map: L.Map | null): map is L.Map {
  return Boolean(map && map.getContainer()?.isConnected);
}

export function CallLocationPicker({ lat, lng, centerLat, centerLng, onPick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const markerRef = useRef<L.CircleMarker | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: [centerLat, centerLng],
      zoom: 12,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
    }).addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      onPickRef.current(event.latlng.lat, event.latlng.lng);
    });

    const resize = () => {
      if (mapAlive(map)) map.invalidateSize();
    };
    const timer = window.setTimeout(resize, 80);
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      markerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
    // Center is applied in the follow-up effect so the map is not rebuilt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapAlive(map) || lat != null) return;
    try {
      map.setView([centerLat, centerLng], map.getZoom() || 12);
    } catch {
      /* map pane not ready */
    }
  }, [centerLat, centerLng, lat]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapAlive(map) || lat == null || lng == null) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    } else {
      markerRef.current = L.circleMarker([lat, lng], {
        radius: 9,
        color: "#0b3b8c",
        fillColor: "#0b3b8c",
        fillOpacity: 0.9,
        weight: 2,
      }).addTo(map);
    }
    try {
      map.setView([lat, lng], Math.max(map.getZoom(), 14));
    } catch {
      /* map pane not ready */
    }
  }, [lat, lng]);

  return <div ref={containerRef} className="h-[320px] w-full rounded-2xl" />;
}
