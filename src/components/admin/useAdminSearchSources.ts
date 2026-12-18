"use client";

import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normalizeCoupon, type StoreCoupon } from "@/lib/coupons";
import { useCatalog } from "@/hooks/useCatalog";

// Busca global: o cardapio publico ja carregado pelo painel + a lista de cupons, lida UMA vez quando a busca abre
// (so leitura, no maximo a cada 5 minutos). Falhou? A busca segue so com o que ja tem.
const TTL = 5 * 60_000;
let cache: { at: number; coupons: StoreCoupon[] } | null = null;
let inflight: Promise<StoreCoupon[]> | null = null;

async function readCoupons(): Promise<StoreCoupon[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.coupons;
  if (!inflight) {
    inflight = getDocs(collection(db, "Cupons"))
      .then((snap) => { const coupons = snap.docs.slice(0, 300).map((d) => normalizeCoupon(d.id, d.data())); cache = { at: Date.now(), coupons }; return coupons; })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

export function useAdminSearchSources(open: boolean) {
  const { products } = useCatalog();
  const [coupons, setCoupons] = useState<StoreCoupon[]>(() => cache?.coupons ?? []);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    readCoupons().then((list) => { if (alive) setCoupons(list); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open]);
  return { products, coupons };
}
