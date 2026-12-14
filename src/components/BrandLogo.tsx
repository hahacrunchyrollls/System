"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "coresync.logo";

/**
 * Built-in brand mark. Drawn inline so the build never depends on a bundled
 * image file; it matches the CoreSync emblem (navy ring, amber core).
 */
function BrandMark({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      role="img"
      aria-label="CoreSync logo"
      className="h-full w-full"
    >
      <defs>
        <linearGradient id="bm-core" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id="bm-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e293b" />
          <stop offset="1" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#bm-ring)" />
      <circle cx="32" cy="32" r="30" fill="none" stroke="#334155" strokeWidth="1.5" />
      <g fill="none" stroke="#64748b" strokeWidth="5" strokeLinecap="round">
        <path d="M14 24c8-10 22-12 32-4" />
        <path d="M50 40c-8 10-22 12-32 4" />
        <path d="M22 50c-10-8-12-22-4-32" />
        <path d="M42 14c10 8 12 22 4 32" />
      </g>
      <path
        d="M32 20l10.4 6v12L32 44l-10.4-6V26z"
        fill="url(#bm-core)"
        stroke="#c2410c"
        strokeWidth="1"
      />
      <path d="M32 20v12l10.4-6M32 32v12M32 32l-10.4-6" stroke="#ea580c" strokeWidth="1" fill="none" opacity="0.55" />
    </svg>
  );
}

/**
 * Brand mark. Prefers the uploaded artwork at /coresync-logo.png, then the
 * server-side /api/logo route, and finally the built-in inline emblem. No
 * image is imported at build time, so a missing asset cannot break the build.
 */
export function BrandLogo({
  size = 40,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const candidates = ["/coresync-logo.png", "/api/logo"];

  useEffect(() => {
    try {
      const cached = window.sessionStorage.getItem(STORAGE_KEY);
      if (cached) {
        setSrc(cached);
        return;
      }
    } catch {
      // Storage may be unavailable; fall through to probing.
    }
    setSrc(candidates[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleError = () => {
    const next = attempt + 1;
    if (next < candidates.length) {
      setAttempt(next);
      setSrc(candidates[next]);
      return;
    }
    setSrc(null);
  };

  useEffect(() => {
    if (src === null) return;
    try {
      window.sessionStorage.setItem(STORAGE_KEY, src);
    } catch {
      // Ignore storage failures.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt="CoreSync logo"
          width={size}
          height={size}
          className="h-full w-full object-contain"
          draggable={false}
          onError={handleError}
        />
      ) : (
        <BrandMark size={size} />
      )}
    </span>
  );
}

export { BrandMark };
