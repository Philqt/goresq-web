import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "alreplmxkpjbteqlewfx.supabase.co",
      },
    ],
  },
};

export default nextConfig;
