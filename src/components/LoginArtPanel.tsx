"use client";

import { useState } from "react";
import { LoginArt } from "@/components/LoginArt";

/**
 * Right-side sign-in artwork. Uses the uploaded Build_Core_login.png through
 * /api/login-art and falls back to the built-in SVG illustration if the image
 * has not been placed in the project yet.
 */
export function LoginArtPanel({ className = "" }: { className?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <LoginArt className={className} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/api/login-art"
      alt="CoreSync furniture showroom and workshop operations"
      className={`${className} object-cover`}
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
