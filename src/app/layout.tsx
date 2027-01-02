import { APP_IDENTITY, IOS_STARTUP_IMAGES } from "@/lib/appIdentity";
import type { Metadata, Viewport } from "next";
// Uma só fonte para cliente e Admin, servida pelo próprio Site (OFL, 25 KB no conjunto latino).
import "@fontsource-variable/plus-jakarta-sans";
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
  manifest: APP_IDENTITY.manifest,
  applicationName: "Da Família Lanches",
  appleWebApp: { capable: true, title: APP_IDENTITY.title, statusBarStyle: "default", startupImage: IOS_STARTUP_IMAGES },
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [
      { url: "/favicon.ico?v=r06", sizes: "any" },
      { url: APP_IDENTITY.icon192, sizes: "192x192", type: "image/png" },
      { url: APP_IDENTITY.icon512, sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=r06",
    apple: [{ url: APP_IDENTITY.apple, sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#111111",
};

// Lembranca local (so neste aparelho): altura medida do banner e do aviso operacional na ultima visita; a Home reserva esse espaco desde o primeiro desenho.
const BANNER_HINT_SCRIPT='try{var h=document.documentElement,r=JSON.parse(localStorage.getItem("dfl-reserve-v1")||"{}")[innerWidth<700?"m":"d"]||{};var m=innerWidth<700,b=r.b===undefined?(m?234:220):r.b,n=r.n===undefined?(m?106:89):r.n;if(b>0){h.setAttribute("data-dfl-banner-hint","1");h.style.setProperty("--dfl-banner-reserve",b+"px")}if(n>0){h.setAttribute("data-dfl-notice-hint","1");h.style.setProperty("--dfl-notice-reserve",n+"px")}}catch(e){}';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body><script dangerouslySetInnerHTML={{__html:BANNER_HINT_SCRIPT}}/><AppShell>{children}</AppShell></body></html>;
}
