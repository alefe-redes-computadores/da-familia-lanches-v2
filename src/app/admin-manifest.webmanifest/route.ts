import { NextRequest, NextResponse } from "next/server";
import { APP_IDENTITY } from "@/lib/appIdentity";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const adminHost = (request.headers.get("host") || "").split(":")[0].toLowerCase() === "admin.dafamilialanches.com.br";
  const root = adminHost ? "/" : "/admin";
  return NextResponse.json({
    id: root,
    name: APP_IDENTITY.adminName,
    short_name: APP_IDENTITY.adminTitle,
    description: "Central operacional da Da Família Lanches",
    lang: "pt-BR",
    start_url: root,
    scope: adminHost ? "/" : "/admin/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    background_color: "#f5f3ed",
    theme_color: "#0b0b0c",
    categories: ["business", "productivity"],
    prefer_related_applications: false,
    icons: APP_IDENTITY.adminIcons,
    shortcuts: [{ name: "Pedidos", short_name: "Pedidos", url: root }],
  }, { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=300" } });
}
