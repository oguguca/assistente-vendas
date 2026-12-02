import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // o botão flutuante do modo de desenvolvimento cobria o menu
  devIndicators: false,
  experimental: {
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
