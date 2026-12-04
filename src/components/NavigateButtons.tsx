import { Navigation } from "lucide-react";
import { googleMapsNavigateUrl, wazeNavigateUrl } from "@/lib/navigate";

type Props = {
  lat: number;
  lng: number;
};

export function NavigateButtons({ lat, lng }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={googleMapsNavigateUrl(lat, lng)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white"
      >
        <Navigation size={16} />
        Google Maps
      </a>
      <a
        href={wazeNavigateUrl(lat, lng)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-bold text-brand"
      >
        Waze
      </a>
    </div>
  );
}
