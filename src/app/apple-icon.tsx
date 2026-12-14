import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iOS; same simplified mark as the favicon. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(160deg, #1c2a44 0%, #0d1526 100%)",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 8,
            borderRadius: 44,
            border: "4px solid rgba(56,189,248,0.5)",
          }}
        />
        <div
          style={{
            position: "absolute",
            width: 106,
            height: 106,
            borderRadius: 106,
            border: "12px solid #38bdf8",
            borderTopColor: "transparent",
            borderRightColor: "transparent",
            transform: "rotate(38deg)",
          }}
        />
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 10,
            transform: "rotate(45deg)",
            background: "linear-gradient(150deg, #fde68a 0%, #fbbf24 45%, #d97706 100%)",
            boxShadow: "inset 0 -6px 0 rgba(146,64,14,0.35)",
          }}
        />
      </div>
    ),
    size,
  );
}
