import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Postgres client is a native-free Node package; keep it out of the
  // server bundle so it talks to Supabase through Node's own sockets.
  serverExternalPackages: ["postgres"],
  devIndicators: false,
};

export default nextConfig;
