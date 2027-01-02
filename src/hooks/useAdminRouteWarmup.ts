"use client";

import { useEffect, useRef } from "react";

/** Rotas do fluxo de pedidos que sofrem partida a frio (primeira chamada ~1,5 s mais lenta). */
export const ADMIN_WARMUP_ROUTES = ["/api/admin/orders/accept", "/api/admin/orders/relay", "/api/admin/orders/confirm-pix"] as const;
export const ADMIN_WARMUP_MIN_GAP_MS = 300_000;
export const ADMIN_WARMUP_INTERVAL_MS = 600_000;

/**
 * Mantém as rotas de aceite/relay "quentes" enquanto o painel está aberto e visível.
 * Usa GET sem credenciais: as rotas não aceitam GET autenticado: respondem 405/401 sem ler nem gravar nada,
 * mas a função serverless já foi iniciada quando o "Aceitar pedido" chegar.
 */
export function useAdminRouteWarmup(newOrders: number) {
  const lastWarm = useRef(0);
  const previousNew = useRef(newOrders);

  useEffect(() => {
    const warm = (force = false) => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (!force && now - lastWarm.current < ADMIN_WARMUP_MIN_GAP_MS) return;
      lastWarm.current = now;
      for (const route of ADMIN_WARMUP_ROUTES) {
        void fetch(route, { method: "GET", cache: "no-store", credentials: "omit" }).catch(() => undefined);
      }
    };
    warm();
    const timer = window.setInterval(() => warm(), ADMIN_WARMUP_INTERVAL_MS);
    const onVisible = () => warm();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, []);

  // Chegou pedido novo: aquece agora (o toque em "Aceitar" costuma vir em segundos).
  useEffect(() => {
    if (newOrders > previousNew.current && document.visibilityState === "visible") {
      lastWarm.current = Date.now();
      for (const route of ADMIN_WARMUP_ROUTES) void fetch(route, { method: "GET", cache: "no-store", credentials: "omit" }).catch(() => undefined);
    }
    previousNew.current = newOrders;
  }, [newOrders]);
}
