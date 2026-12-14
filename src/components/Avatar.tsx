/**
 * Identity seal for an account.
 *
 * The default in every template is a gradient circle with initials. This is a
 * small printed badge instead: a deep plate tinted with a per-name hue, a
 * one-corner cut like a luggage tag, a hairline edge, a faint diagonal
 * texture and the monogram in a light tint of the same hue. Hue comes from
 * the name, so one account keeps the same seal everywhere and no two built-in
 * demo users look alike.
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

/** Designed hues around the wheel; each keeps a readable plate and light ink. */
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
  const tone = hashName(`${name}~46`) % HUES.length;
  const hue = HUES[tone];
  const label = monogram(name);

  const plateTop = `hsl(${hue} 42% 26%)`;
  const plateBottom = `hsl(${hue} 46% 15%)`;
  const edge = `hsl(${hue} 58% 46% / 0.85)`;
  const ink = `hsl(${hue} 84% 84%)`;
  const accent = `hsl(${hue} 88% 66%)`;

  const r = Math.round(size * 0.3);
  const cut = Math.max(3, Math.round(size * 0.1));
  const hair = Math.max(1, Math.round(size / 28));
  const texture = Math.max(3, Math.round(size / 7));

  return (
    <span
      className={`relative inline-flex shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          // one squared corner reads as a tag rather than a generic avatar
          borderRadius: `${r}px ${r}px ${cut}px ${r}px`,
          background: `linear-gradient(155deg, ${plateTop} 0%, ${plateBottom} 100%)`,
          border: `${hair}px solid ${edge}`,
          boxShadow: `inset 0 ${hair}px 0 hsl(${hue} 52% 62% / 0.28), inset 0 -${hair * 2}px 0 hsl(${hue} 60% 8% / 0.3)`,
        }}
      />
      <span
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden opacity-[0.13]"
        style={{
          borderRadius: `${r}px ${r}px ${cut}px ${r}px`,
          backgroundImage: `repeating-linear-gradient(118deg, hsl(${hue} 90% 78% / 0.9) 0px, hsl(${hue} 90% 78% / 0.9) ${hair}px, transparent ${hair}px, transparent ${texture}px)`,
        }}
      />
      {/* tone strip along the square corner, so the cut has a reason */}
      <span
        aria-hidden="true"
        className="absolute"
        style={{
          right: 0,
          bottom: 0,
          width: Math.max(4, Math.round(size * 0.3)),
          height: Math.max(2, Math.round(size * 0.06)),
          background: accent,
          borderBottomRightRadius: cut,
          opacity: 0.95,
        }}
      />
      <span
        className="relative flex h-full w-full items-center justify-center font-bold"
        style={{
          color: ink,
          fontSize: Math.max(9, Math.round(size * 0.35)),
          lineHeight: 1,
          letterSpacing: size > 30 ? "0.02em" : "0",
          textShadow: `0 1px 2px hsl(${hue} 60% 6% / 0.75)`,
          // keep clear of the tinted strip in the corner
          paddingBottom: Math.round(size * 0.04),
        }}
      >
        {label}
      </span>
      {online ? (
        <span
          className="absolute rounded-full bg-emerald-400"
          style={{
            right: -2,
            top: -2,
            width: Math.max(7, Math.round(size * 0.2)),
            height: Math.max(7, Math.round(size * 0.2)),
            boxShadow: `0 0 0 ${Math.max(2, Math.round(size * 0.045))}px #151935`,
          }}
        />
      ) : null}
    </span>
  );
}
