/**
 * Identity seal for an account.
 *
 * A neutral slate plate with a tone bar down one edge and the monogram in a
 * light ink. The hue comes from the name, so an account keeps the same accent
 * everywhere, but the surface stays quiet: the colour is a detail, not a
 * block, which keeps a long list of accounts from looking like confetti.
 */

/** Stable 32-bit hash so one name always picks the same seal. */
function hashName(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i += 1) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // avalanche, so similar names do not land on neighbouring buckets
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Designed hues around the wheel; each reads clearly on the slate plate. */
const HUES = [6, 24, 42, 64, 88, 112, 136, 160, 184, 204, 222, 240, 262, 284, 306, 330];

export function monogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  name,
  size = 40,
  online = false,
  className = "",
}: {
  name: string;
  size?: number;
  /** Shows the presence dot; omit it where presence is not meaningful. */
  online?: boolean;
  className?: string;
}) {
  const hue = HUES[hashName(`${name}~46`) % HUES.length];
  const label = monogram(name);

  const accent = `hsl(${hue} 72% 60%)`;
  const bar = Math.max(2, Math.round(size * 0.1));
  const radius = Math.round(size * 0.28);

  return (
    <span
      className={`relative inline-flex shrink-0 overflow-hidden ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        background: "#1c2436",
        boxShadow: "inset 0 0 0 1px rgba(148,163,184,0.14)",
      }}
    >
      <span
        aria-hidden="true"
        className="absolute top-0 bottom-0 left-0"
        style={{ width: bar, background: accent }}
      />
      <span
        className="flex h-full w-full items-center justify-center font-bold"
        style={{
          paddingLeft: bar,
          color: "#dbe3f0",
          fontSize: Math.max(9, Math.round(size * 0.35)),
          lineHeight: 1,
          letterSpacing: size > 30 ? "0.01em" : "0",
        }}
      >
        {label}
      </span>
      {online ? (
        <span
          className="absolute rounded-full bg-emerald-400"
          style={{
            right: -1,
            top: -1,
            width: Math.max(7, Math.round(size * 0.2)),
            height: Math.max(7, Math.round(size * 0.2)),
            boxShadow: `0 0 0 ${Math.max(2, Math.round(size * 0.045))}px #151935`,
          }}
        />
      ) : null}
    </span>
  );
}
