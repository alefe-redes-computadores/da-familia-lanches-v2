import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [360, 390, 430, 640, 750, 828, 1080, 1200],
    imageSizes: [64, 80, 96, 128, 160, 192, 256, 320],
    remotePatterns: [
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "github.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "media.dafamilialanches.com.br", pathname: "/**", search: "" },
      { protocol: "https", hostname: "cdn.dafamilialanches.com.br", pathname: "/**", search: "" },
      { protocol: "https", hostname: "midia.dafamilialanches.com.br", pathname: "/**", search: "" },
    ],
  },
};

export default nextConfig;
