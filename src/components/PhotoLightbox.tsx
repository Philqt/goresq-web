"use client";

import { useEffect } from "react";
import { Expand, X } from "lucide-react";

type PhotoThumbProps = {
  src: string;
  alt?: string;
  className?: string;
  heightClass?: string;
  onOpen: () => void;
};

export function PhotoThumb({
  src,
  alt = "Incident photo",
  className = "",
  heightClass = "h-[220px]",
  onOpen,
}: PhotoThumbProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group relative block w-full overflow-hidden rounded-xl bg-[#e2e8f0] text-left ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className={`${heightClass} w-full object-cover transition duration-300 group-hover:scale-[1.03]`}
      />
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-slate-950/55 px-3 py-2 text-xs font-bold text-white opacity-95 sm:text-sm">
        <Expand size={14} />
        Click to view full photo
      </span>
    </button>
  );
}

export function PhotoLightbox({
  src,
  alt = "Incident photo",
  onClose,
}: {
  src: string;
  alt?: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Full photo"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
        aria-label="Close photo"
      >
        <X size={20} />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[88vh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
      />
      <a
        href={src}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => event.stopPropagation()}
        className="absolute bottom-5 rounded-full bg-white px-4 py-2 text-sm font-bold text-brand"
      >
        Open original
      </a>
    </div>
  );
}
