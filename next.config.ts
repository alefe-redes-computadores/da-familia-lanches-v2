import type { NextConfig } from "next";

/**
 * Cabecalhos de seguranca basicos para todo o site. `/acompanhar` fica de fora: o middleware ja aplica a
 * politica propria (CSP restritiva, `no-referrer`, frame DENY). O site nao usa geolocalizacao, camera,
 * microfone nem iframes de terceiros. CSP completa fica para um passo proprio (modo Report-Only primeiro).
 */
export const DFL_SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/((?!acompanhar).*)", headers: DFL_SECURITY_HEADERS }];
  },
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
