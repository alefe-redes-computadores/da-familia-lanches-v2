"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { readCampaignOrigin, writeCampaignOrigin } from "@/lib/commercialLinks";
import { entryCode, isEntryOrigin, ORIGIN_PARAM } from "@/lib/channelRoutes";
import { currentWelcomeCoupon, welcomeCouponSentence, WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import { normalizeWelcome, visitorOrigin, welcomeApplies } from "@/lib/welcomeCampaign";
import { WelcomeBanner } from "./WelcomeBanner";

const DISMISS_KEY = "dfl-welcome-dismissed-v1";

// Guarda o rótulo da origem (para o pedido) e mostra a divulgação configurada no Admin para aquele público.
// Só aparece se o cupom estiver valendo; nada é aplicado sozinho.
export function OriginWelcome() {
  const [banner, setBanner] = useState<{ title: string; description: string; code: string; conditions: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    const url = new URL(window.location.href);
    const arrived = url.searchParams.get(ORIGIN_PARAM) ?? "";
    if (isEntryOrigin(arrived)) {
      // "Direto" não apaga uma origem já conhecida neste aparelho.
      if (arrived !== "direto" || !readCampaignOrigin()) writeCampaignOrigin(entryCode(arrived));
      url.searchParams.delete(ORIGIN_PARAM);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    try { if (sessionStorage.getItem(DISMISS_KEY)) return; } catch { /* sem armazenamento: pode mostrar */ }
    const origin = visitorOrigin(readCampaignOrigin());
    void (async () => {
      const { fs: { doc, getDoc }, db } = await loadFirestore();
      const settings = await getDoc(doc(db, "settings", "officialChannels"));
      const campaign = normalizeWelcome(settings.data()?.welcome);
      if (!welcomeApplies(campaign, origin)) return;
      const coupon = await getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE));
      const rules = currentWelcomeCoupon(coupon.exists() ? coupon.data() : null);
      if (alive && rules) setBanner({ title: campaign.title, description: campaign.description, code: rules.code, conditions: welcomeCouponSentence(rules) });
    })().catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!banner) return null;
  const close = () => { setBanner(null); try { sessionStorage.setItem(DISMISS_KEY, "1"); } catch { /* opcional */ } };
  const copy = async () => { try { await navigator.clipboard.writeText(banner.code); setCopied(true); } catch { setCopied(false); } };
  return <WelcomeBanner {...banner} copied={copied} onCopy={() => void copy()} onClose={close} />;
}
