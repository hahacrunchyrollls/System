import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/**
 * Favicon for the browser tab.
 *
 * The full emblem turns into a smudge at 16px, so this draws a simplified
 * mark instead: the navy disc, the amber core and two orbit arcs — the same
 * shapes as the brand, reduced to what survives at icon size. The full
 * artwork stays at public/coresync-logo.png for the in-app logo.
 */
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "transparent",
        }}
      >
        <div
          style={{
            width: 512,
            height: 512,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            borderRadius: 512,
            background: "linear-gradient(160deg, #1c2a44 0%, #0d1526 100%)",
            boxShadow: "inset 0 -26px 0 rgba(0,0,0,0.28)",
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 18,
              borderRadius: 512,
              border: "9px solid rgba(56,189,248,0.5)",
            }}
          />
          <div
            style={{
              position: "absolute",
              width: 296,
              height: 296,
              borderRadius: 512,
              border: "34px solid #38bdf8",
              borderTopColor: "transparent",
              borderRightColor: "transparent",
              transform: "rotate(38deg)",
            }}
          />
          <div
            style={{
              position: "absolute",
              width: 296,
              height: 296,
              borderRadius: 512,
              border: "20px solid #1d4ed8",
              borderBottomColor: "transparent",
              borderLeftColor: "transparent",
              transform: "rotate(38deg)",
              opacity: 0.85,
            }}
          />
          <div
            style={{
              width: 168,
              height: 168,
              display: "flex",
              transform: "rotate(45deg)",
              borderRadius: 26,
              background: "linear-gradient(150deg, #fde68a 0%, #fbbf24 45%, #d97706 100%)",
              boxShadow: "inset 0 -18px 0 rgba(146,64,14,0.35)",
            }}
          />
        </div>
      </div>
    ),
    size,
  );
}
