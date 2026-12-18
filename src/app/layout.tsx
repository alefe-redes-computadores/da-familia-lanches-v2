import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_ORIGIN,SITE_TITLE,SITE_DESCRIPTION,SITE_COVER } from "@/lib/publicSiteIdentity";
import { AppShell } from "@/components/layout/AppShell";


export const metadata: Metadata = {
  metadataBase:new URL(SITE_ORIGIN),
  title: { default: SITE_TITLE, template: "%s | Da Família Lanches" },
  description: SITE_DESCRIPTION,
  alternates:{canonical:"/"},
  openGraph:{type:"website",locale:"pt_BR",siteName:"Da Família Lanches",title:SITE_TITLE,description:SITE_DESCRIPTION,url:"/",images:[{url:SITE_COVER,alt:"Lanche Bitela da Da Família Lanches"}]},
  twitter:{card:"summary_large_image",title:SITE_TITLE,description:SITE_DESCRIPTION,images:[SITE_COVER]},
  manifest: "/manifest.json?v=23",
  applicationName: "Da Família Lanches",
  appleWebApp: { capable: true, title: "Da Família", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon.ico?v=23", sizes: "any" },
      { url: "/icon-192x192.png?v=23", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png?v=23", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=23",
    apple: [{ url: "/apple-touch-icon.png?v=23", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111111",
};

// Lembranca local (so neste aparelho): se o visitante ja viu banner de campanha, a Home reserva o espaco dele desde o primeiro desenho.
const BANNER_HINT_SCRIPT='try{if(localStorage.getItem("dfl-campaign-banner-hint")==="1")document.documentElement.setAttribute("data-dfl-banner-hint","1")}catch(e){}';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body><script dangerouslySetInnerHTML={{__html:BANNER_HINT_SCRIPT}}/><AppShell>{children}</AppShell></body></html>;
}
