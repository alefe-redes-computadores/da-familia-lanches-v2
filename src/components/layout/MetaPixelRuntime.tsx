"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadMetaPixel, metaPixelConfigured, readAdsConsent, trackPixel } from "@/lib/metaPixel";

// Nao faz nada sem ID configurado e sem aceite. Acompanha a navegacao so com PageView generico.
export function MetaPixelRuntime() {
  const pathname = usePathname();
  useEffect(() => {
    if (!metaPixelConfigured()) return;
    if (readAdsConsent() === "granted") { loadMetaPixel(); trackPixel("PageView"); }
    const onConsent = (event: Event) => { if ((event as CustomEvent).detail === "granted") { loadMetaPixel(); trackPixel("PageView"); } };
    window.addEventListener("dfl:ads-consent", onConsent);
    return () => window.removeEventListener("dfl:ads-consent", onConsent);
  }, [pathname]);
  return null;
}
