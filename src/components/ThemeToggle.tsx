"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";

const STORAGE_KEY = "coresync.theme";

export function ThemeToggle({
  tone = "dark",
  size = "sm",
  className = "",
}: {
  tone?: "dark" | "light";
  size?: "sm" | "lg";
  className?: string;
}) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    setDark(next);

    const root = document.documentElement;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const viewDocument = document as unknown as {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> };
    };

    if (viewDocument.startViewTransition && !reducedMotion) {
      // Full-page crossfade handled by the View Transitions API.
      viewDocument.startViewTransition(() => {
        root.classList.toggle("dark", next);
      });
    } else {
      root.classList.add("theme-transition");
      root.classList.toggle("dark", next);
      window.setTimeout(() => root.classList.remove("theme-transition"), 2100);
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Storage can be unavailable; the session still switches.
    }
  };

  const toneClasses =
    tone === "light"
      ? "border-stone-200 bg-white text-stone-700 hover:bg-stone-100 hover:text-stone-900"
      : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white";

  const sizeClasses =
    size === "lg"
      ? "h-14 w-14 rounded-full shadow-xl"
      : "h-8 w-8 rounded-lg";

  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={`flex items-center justify-center border transition ${toneClasses} ${sizeClasses} ${className}`}
    >
      <span key={dark ? "sun" : "moon"} className="animate-pop">
        <Icon
          name={dark ? "sun" : "moon"}
          className={size === "lg" ? "h-6 w-6" : "h-4 w-4"}
        />
      </span>
    </button>
  );
}
