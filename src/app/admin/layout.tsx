import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./admin-ui.css";
import { AdminPwa } from "@/components/admin/AdminPwa";
import { AdminExperienceProvider } from "@/components/admin/ui/AdminExperienceProvider";
import "@/components/admin/ui/admin-foundation.css";

export const metadata: Metadata = {
  title: "DFL Admin",
  description: "Painel administrativo da Da Família Lanches",
  // O painel é operacional, não uma landing page pública de busca.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
  applicationName: "DFL Admin",
  manifest: "/admin-manifest.webmanifest?v=20",
  appleWebApp: {
    capable: true,
    title: "DFL Admin",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      {
        url: "/admin-icon-192x192.png?v=r06",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/admin-icon-512x512.png?v=r06",
        sizes: "512x512",
        type: "image/png",
      },
    ],
    shortcut: "/admin-icon-192x192.png?v=r06",
    apple: [
      {
        url: "/admin-apple-touch-icon.png?v=r06",
        sizes: "180x180",
        type: "image/png",
      },
    ],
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
