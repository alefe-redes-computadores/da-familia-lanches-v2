import type { Metadata, Viewport } from "next";
import { APP_IDENTITY, COMMAND_STARTUP_IMAGES } from "@/lib/appIdentity";
import "@fontsource-variable/plus-jakarta-sans";
import "./admin-ui.css";
import { AdminPwa } from "@/components/admin/AdminPwa";
import { AdminExperienceProvider } from "@/components/admin/ui/AdminExperienceProvider";
import "@/components/admin/ui/admin-foundation.css";

export const metadata: Metadata = {
  title: "DFL COMMAND",
  description: "Painel administrativo da Da Família Lanches",
  // O painel é operacional, não uma landing page pública de busca.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
  applicationName: APP_IDENTITY.adminName,
  manifest: "/admin-manifest.webmanifest?v=r17",
  appleWebApp: {
    capable: true,
    title: APP_IDENTITY.adminTitle,
    statusBarStyle: "black-translucent",
    startupImage: COMMAND_STARTUP_IMAGES,
  },
  icons: {
    icon: APP_IDENTITY.adminIcons.filter((item) => item.purpose === "any").map((item) => ({ url: item.src, sizes: item.sizes, type: item.type })),
    shortcut: APP_IDENTITY.adminIcons[0].src,
    apple: [{ url: APP_IDENTITY.adminApple, sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0b0c",
};

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div data-admin-ui>
      <AdminExperienceProvider>
        <AdminPwa />
        {children}
      </AdminExperienceProvider>
    </div>
  );
}
