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
  // Localização só para o próprio site: a nova tentativa de entrega oferece enviá-la, com permissão do cliente.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

/**
 * CSP em modo REPORT-ONLY: nada e bloqueado; violacoes vao para /api/csp-report (log do servidor). As origens
 * foram levantadas no navegador do cliente: Firestore, login Firebase/Google (popup), ViaCEP e o beacon do
 * Cloudflare. Imagens aceitam qualquer https (fotos de perfil Google, midia do catalogo e campanhas).
 * `'unsafe-inline'` em script/style e necessario hoje (scripts inline do Next e estilos em linha); apertar com
 * nonce e passo posterior, depois de ler os relatorios. Sem `unsafe-eval`. `/acompanhar`, `/admin` e `/api`
 * ficam de fora (politica propria / host admin com outras origens).
 */
export const DFL_CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://apis.google.com https://connect.facebook.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://firestore.googleapis.com https://firebasestorage.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseinstallations.googleapis.com https://www.googleapis.com https://viacep.com.br https://cloudflareinsights.com https://www.facebook.com https://connect.facebook.net",
  "frame-src https://da-familia-lanches.firebaseapp.com https://accounts.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");

/**
 * Páginas públicas montadas no servidor, reaproveitadas na borda. Os dados já são públicos (sem cookie nem conta),
 * o navegador confirma o cardápio depois de abrir e toda mudança do Gestor apaga a etiqueta (src/lib/server/edgeCache.ts).
 */
const edgePage = (source: string, seconds: number, tags: string) => ({
  source,
  missing: [{ type: "host" as const, value: "admin.dafamilialanches.com.br" }],
  headers: [
    { key: "Vercel-CDN-Cache-Control", value: `public, max-age=${seconds}` },
    { key: "Vercel-Cache-Tag", value: tags },
  ],
});
export const DFL_EDGE_PAGES = [
  edgePage("/", 300, "dfl-catalog,dfl-visual-campaigns"),
  edgePage("/:section((?!(?:api|admin|acompanhar|ir|p|hml|_next)(?:/|$))[^/.]+)/:slug([^/.]+)", 3600, "dfl-catalog"),
  edgePage("/sitemap.xml", 3600, "dfl-catalog"),
];

const nextConfig: NextConfig = {
  // Identidade real da versão: derivada dos metadados do build (Vercel), exposta ao navegador.
  env: { NEXT_PUBLIC_DFL_BUILD_SHA: process.env.VERCEL_GIT_COMMIT_SHA || "" },
  // Referências antigas do cardápio ainda apontam para .png/.jpg; as fotos foram convertidas para .webp com o
  // mesmo nome. Só vale quando o arquivo original não existe (rewrite depois dos arquivos públicos).
  async rewrites() {
    return [{ source: "/img/:name(nigucim|nimin|padana|promo1|promo2|promo3|promo5|promo6|promo7|promo10|purizin|simprao|trembao|coca|delvalle-uva).:ext(png|jpg)", destination: "/img/:name.webp" }];
  },
  async headers() {
    return [
      { source: "/((?!acompanhar).*)", headers: DFL_SECURITY_HEADERS },
      {
        source: "/((?!acompanhar|admin|api).*)",
        missing: [{ type: "host", value: "admin.dafamilialanches.com.br" }],
        headers: [
          { key: "Content-Security-Policy-Report-Only", value: DFL_CSP_REPORT_ONLY },
          { key: "Reporting-Endpoints", value: 'csp="/api/csp-report"' },
        ],
      },
      ...DFL_EDGE_PAGES,
    ];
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
