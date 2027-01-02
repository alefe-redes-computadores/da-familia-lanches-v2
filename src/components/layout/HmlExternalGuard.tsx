"use client";

import { useEffect, useState } from "react";
import { IS_HML } from "@/lib/buildInfo";
import { HML_BLOCKED_MESSAGE, isExternalDestination, mayShareInHml } from "@/lib/hmlExternalGuard";
import styles from "./HmlEnvironmentStrip.module.css";

/** Última barreira da homologação: clique ou window.open para fora do Site não sai. Nada faz fora do build HML. */
export function HmlExternalGuard() {
  const [blocked, setBlocked] = useState(0);
  useEffect(() => {
    if (!IS_HML) return;
    const origin = window.location.origin;
    const warn = () => setBlocked((n) => n + 1);
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href], area[href]");
      const href = link?.getAttribute("href");
      if (!href || href.startsWith("#") || !isExternalDestination(href, origin)) return;
      event.preventDefault();
      event.stopPropagation();
      warn();
    };
    const nativeOpen = window.open;
    window.open = ((url?: string | URL, target?: string, features?: string) => {
      if (url && String(url) !== "" && isExternalDestination(String(url), origin)) { warn(); return null; }
      return nativeOpen.call(window, url, target, features);
    }) as typeof window.open;
    const nativeShare = navigator.share;
    if (typeof nativeShare === "function") {
      navigator.share = (data?: ShareData) => {
        if (mayShareInHml(data, origin)) return nativeShare.call(navigator, data);
        warn();
        return Promise.resolve();
      };
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      window.open = nativeOpen;
      if (typeof nativeShare === "function") navigator.share = nativeShare;
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);
  useEffect(() => {
    if (!blocked) return;
    const t = window.setTimeout(() => setBlocked(0), 4000);
    return () => window.clearTimeout(t);
  }, [blocked]);
  return blocked ? <p role="status" className={styles.blocked}>{HML_BLOCKED_MESSAGE}</p> : null;
}
