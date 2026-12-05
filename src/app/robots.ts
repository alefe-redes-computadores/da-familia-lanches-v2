import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/acompanhar", "/atualizacoes", "/preferencias-email"] },
    sitemap: "https://dafamilialanches.com.br/sitemap.xml",
  };
}
