"use client";

import { withFulfillment } from "@/lib/fulfillment";
import { shouldReconnectOrders } from "@/lib/adminOrdersReconnect";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normalizarStatus } from "@/lib/orderUtils";
import { orderDateToMillis } from "@/lib/orderCompat";
import { orderHistoryTimestamp, isAwaitingCommercialAcceptance, type AdminOrder } from "@/lib/adminOrders";
import { recordFirestoreReadEstimate } from "@/lib/firestoreReadBudget";
import { adminNotificationPrefEnabled, adminLocalQuietHoursActive, adminLocalAlertBody } from "@/lib/adminNotificationPrefs";

const ACTIVE_QUERY_STATUSES = [
  "Pendente",
  "Em Produção",
  "Agendado",
  "Pronto",
  "Saiu para Entrega",
  "Saiu para entrega",
  "Em rota",
] as const;

const ACTIVE_CANONICAL = new Set([
  "Pendente",
  "Em Produção",
  "Agendado",
  "Pronto",
  "Saiu para Entrega",
]);

function orderMillis(order: AdminOrder) {
  const status = normalizarStatus(order.status);
  if (status === "Finalizado" || status === "Cancelado") {
    return orderHistoryTimestamp(order);
  }
  return orderDateToMillis(order.statusUpdatedAt) ||
    orderDateToMillis(order.data) ||
    orderDateToMillis(order.createdAt);
}

function newestFirst(a: AdminOrder, b: AdminOrder) {
  return orderMillis(b) - orderMillis(a) ||
    String(b.id).localeCompare(String(a.id));
}

type AdminAlarmCandidate = {
  id: string;
  title: string;
  body: string;
  url?: string;
  tag?: string;
};

function alarmCandidate(order: AdminOrder): AdminAlarmCandidate {
  const id = String(order.id);
  return {
    id,
    title: "Novo pedido na cozinha",
    body: `${String(
      order.userName ||
      order.clienteNome ||
      order.nomeCliente ||
      "Cliente",
    )} - pedido #${id.slice(-8).toUpperCase()}`,
    url: `/admin?stage=cozinha&order=${encodeURIComponent(id)}`,
    tag: `new-order-${id}`,
  };
}

export function useAdminOrders(currentUser: User | null, admins: string[]) {
  const [pedidos, setPedidos] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmedUid, setConfirmedUid] = useState<string | null>(null);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const alarmOwnerRef = useRef<string | null>(null);
  const listenerDownRef = useRef(false);
  const retryActive = useCallback(() => setRetryVersion(v=>v+1), []);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  // Zero só depois de o histórico ter sido lido: sem leitura, a contagem é desconhecida.
  const [historyReady, setHistoryReady] = useState(false);
  const [historySearchLoading, setHistorySearchLoading] = useState(false);
  const [alarmeAtivo, setAlarmeAtivo] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const initializedRef = useRef(false);
  const alertedPendingIdsRef = useRef<Set<string>>(new Set());
  const acknowledgedPendingIdsRef = useRef<Set<string>>(new Set());
  const knownActiveStatusRef = useRef<Map<string, string>>(new Map());
  const authoritativeOrdersRef =
    useRef<Map<string, AdminOrder>>(new Map());
  const realtimeOrdersRef =
    useRef<Map<string, AdminOrder>>(new Map());
  const historyCursorRef = useRef<string | null>(null);
  const historyBusyRef = useRef(false);
  const cancelledRef = useRef(false);
  // Uma confirmacao invalida qualquer play() iniciado antes do aceite.
  const alarmGenerationRef = useRef(0);
  const alarmActiveRef = useRef(false);
  const alarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const silenceAlarm = useCallback(() => {
    alarmGenerationRef.current += 1;
    alarmActiveRef.current = false;
    if (alarmTimeoutRef.current !== null) {
      clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
    }
    setAlarmeAtivo(false);
    const target = audioRef.current;
    target?.pause();
    if (target) target.currentTime = 0;
    navigator.vibrate?.(0);
  }, []);

  const raiseAdminAlarm = useCallback((candidates: AdminAlarmCandidate[]) => {
    const fresh = candidates.filter((candidate) => {
      const id = candidate.id.trim();
      return Boolean(id) &&
        !acknowledgedPendingIdsRef.current.has(id) &&
        !alertedPendingIdsRef.current.has(id);
    });
    if (!fresh.length) return;

    for (const candidate of fresh) {
      alertedPendingIdsRef.current.add(candidate.id);
    }
    const newOrderAlerts=adminNotificationPrefEnabled("newOrders");
    const soundAndVibration=adminNotificationPrefEnabled("soundAndVibration") && !adminLocalQuietHoursActive();
    const generation = ++alarmGenerationRef.current;
    if (newOrderAlerts) {
      alarmActiveRef.current = true;
      setAlarmeAtivo(true);
      // Sem toque infinito: 35 segundos por lote; pedidos novos rearmam.
      if (alarmTimeoutRef.current !== null) clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = setTimeout(() => {
        if (alarmGenerationRef.current === generation) silenceAlarm();
      }, 35000);
    }

    void (async () => {
      if(!newOrderAlerts)return;
      let audible = false;
      const target = audioRef.current;
      if (target && soundAndVibration && alarmGenerationRef.current === generation) {
        try {
          target.currentTime = 0;
          await target.play();
          // Promise de autoplay pode resolver DEPOIS de uma confirmacao.
          if (alarmGenerationRef.current !== generation || !alarmActiveRef.current) {
            target.pause();
            target.currentTime = 0;
            return;
          }
          audible = true;
        } catch (error) {
          console.warn("[admin/orders] áudio local bloqueado; usando fallback do sistema", error);
        }
      }
      if (alarmGenerationRef.current !== generation || !alarmActiveRef.current) return;
      if (!audible && soundAndVibration) navigator.vibrate?.([220,100,220,100,320]);

      for (const candidate of fresh) {
        window.dispatchEvent(new CustomEvent("dfl:admin-alert", {
          detail: {
            id: candidate.id,
            title: candidate.title,
            body: adminLocalAlertBody(candidate.body),
            url: candidate.url ?? `/admin?stage=cozinha&order=${encodeURIComponent(candidate.id)}`,
            tag: candidate.tag ?? `new-order-${candidate.id}`,
            forceVisible: !audible,
          },
        }));
      }
    })();
  }, [silenceAlarm]);

  const reconhecerPedido = useCallback((id: string) => {
    const cleanId = String(id).trim();
    if (!cleanId) return;
    acknowledgedPendingIdsRef.current.add(cleanId);
    alertedPendingIdsRef.current.add(cleanId);
    // Reconhecer um pedido encerra imediatamente o alarme daquele lote,
    // mesmo se houver outros pendentes. Um pedido novo cria outro ciclo.
    silenceAlarm();
    navigator.serviceWorker?.controller?.postMessage({
      type: "DFL_ADMIN_ACK_ORDER", orderId: cleanId,
    });
  }, [silenceAlarm]);

  const desfazerReconhecimentoPedido = useCallback((id: string) => {
    const cleanId = String(id).trim();
    if (!cleanId) return;
    acknowledgedPendingIdsRef.current.delete(cleanId);
    alertedPendingIdsRef.current.delete(cleanId);

    const order =
      realtimeOrdersRef.current.get(cleanId) ??
      authoritativeOrdersRef.current.get(cleanId);

    if (order && isAwaitingCommercialAcceptance(order)) {
      raiseAdminAlarm([alarmCandidate(order)]);
    }
  }, [raiseAdminAlarm]);

  const publish = useCallback(() => {
    const merged = new Map(authoritativeOrdersRef.current);

    /*
     * Versões realtime sempre vencem a autoridade bootstrap
     * para pedidos ainda operacionais.
     */
    for (const [id, order] of realtimeOrdersRef.current) {
      merged.set(id, order);
    }

    const active: AdminOrder[] = [];
    const history: AdminOrder[] = [];

    for (const order of merged.values()) {
      if (ACTIVE_CANONICAL.has(normalizarStatus(order.status))) {
        active.push(order);
      } else {
        history.push(order);
      }
    }

    active.sort(newestFirst);
    history.sort(newestFirst);

    setPedidos([...active, ...history]);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || audioRef.current) return;

    const audio = new Audio("/notification-default.wav");

    audio.loop = true;
    audio.volume = 1;
    audio.preload = "auto";
    audio.load();
    audioRef.current = audio;

    const unlock = () => {
      const target = audioRef.current;
      if (!target) return;

      void target.play().then(() => {
        // Nao ressuscitar áudio depois do aceite e nem pausar alerta novo.
        if (!alarmActiveRef.current) {
          target.pause();
          target.currentTime = 0;
        }
        window.removeEventListener("click", unlock);
        window.removeEventListener("touchstart", unlock);
      }).catch(() => undefined);
    };

    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });

    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("touchstart", unlock);
      audio.pause();
      if (alarmTimeoutRef.current !== null) clearTimeout(alarmTimeoutRef.current);
      alarmTimeoutRef.current = null;
      alarmGenerationRef.current += 1;
      alarmActiveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    let lastAt = 0;
    const recover = () => {
      if (document.visibilityState === "hidden") { hiddenAt = hiddenAt || Date.now(); return; }
      const now = Date.now();
      const hiddenMs = hiddenAt ? now - hiddenAt : 0;
      hiddenAt = 0;
      if (!shouldReconnectOrders({ failed: listenerDownRef.current, hiddenMs, sinceLastMs: now - lastAt, visible: true, online: navigator.onLine !== false })) return;
      lastAt = now;
      retryActive();
    };
    document.addEventListener("visibilitychange", recover);
    window.addEventListener("focus", recover);
    window.addEventListener("online", recover);
    return () => {
      document.removeEventListener("visibilitychange", recover);
      window.removeEventListener("focus", recover);
      window.removeEventListener("online", recover);
    };
  }, [currentUser, retryActive]);

  useEffect(() => {
    const email = currentUser?.email;

    if (!email || !admins.includes(email)) {
      setConfirmedUid(null);
      setLoading(false);
      return;
    }

    // Mesmo usuário = religação: os pedidos na tela, o histórico e os avisos já dados permanecem.
    const reconnecting = alarmOwnerRef.current === currentUser.uid;
    listenerDownRef.current = false;
    setConfirmedUid(null);
    setActiveError(null);
    cancelledRef.current = false;
    if (!reconnecting) initializedRef.current = false;
    if(alarmOwnerRef.current!==currentUser.uid){
      alarmOwnerRef.current=currentUser.uid;
      alertedPendingIdsRef.current = new Set();
      acknowledgedPendingIdsRef.current = new Set();
      setPedidos([]);
      silenceAlarm();
    }
    if (!reconnecting) {
      knownActiveStatusRef.current = new Map();
      authoritativeOrdersRef.current = new Map();
      realtimeOrdersRef.current = new Map();
      historyCursorRef.current = null;
      setHistoryHasMore(false);
      setHistoryReady(false);
      setLoading(true);
    }

    let subscriptionActive = true;
    let serverSnapshotSeen = false;
    let listenerFailed = false;
    const bootstrap = async () => {
      try {
        const token = await currentUser.getIdToken();
        const response = await fetch("/api/admin/orders", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });

        if (!response.ok) {
          throw new Error(`ADMIN_ORDERS_HTTP_${response.status}`);
        }

        const payload = await response.json() as {
          ok?: boolean;
          orders?: AdminOrder[];
          historyCursor?: string | null;
          historyHasMore?: boolean;
        };

        if (!subscriptionActive || cancelledRef.current) return;
        if (!payload.ok || !Array.isArray(payload.orders)) throw new Error('ADMIN_ORDERS_INVALID');

        const loadedHistory = reconnecting ? [...authoritativeOrdersRef.current].filter(([, order]) => !ACTIVE_CANONICAL.has(normalizarStatus(order.status))) : [];
        authoritativeOrdersRef.current = new Map([
          ...loadedHistory,
          ...payload.orders.filter(order => !serverSnapshotSeen || !ACTIVE_CANONICAL.has(normalizarStatus(order.status))).map((order) => [String(order.id), order] as [string, AdminOrder]),
        ]);

        if (!reconnecting) {
          historyCursorRef.current = typeof payload.historyCursor === "string" ? payload.historyCursor : null;
          setHistoryHasMore(payload.historyHasMore === true);
          setHistoryReady(true);
          setHistoryError(null);
        }

        if (!serverSnapshotSeen) {
        knownActiveStatusRef.current = new Map(
          payload.orders
            .filter((order) => ACTIVE_CANONICAL.has(normalizarStatus(order.status)))
            .map((order) => [String(order.id), normalizarStatus(order.status)]),
        );

        raiseAdminAlarm(
          payload.orders
            .filter(isAwaitingCommercialAcceptance)
            .map(alarmCandidate),
        );

        }
        initializedRef.current = true;
        publish();
        if(!listenerFailed){setConfirmedUid(currentUser.uid);setActiveError(null);}
        setLoading(false);
      } catch (error) {
        console.error(
          "[admin/orders] bootstrap autoritativo falhou:",
          error,
        );

        if (subscriptionActive && !cancelledRef.current) {
          if(!serverSnapshotSeen){setConfirmedUid(null);setActiveError('Não foi possível confirmar os pedidos.');}
          if (!reconnecting) setHistoryError("Não foi possível carregar o histórico.");
          setLoading(false);
        }
      }
    };

    void bootstrap();

    /*
     * Um único listener para toda a fila operacional.
     * Sem orderBy: não depende de índice composto.
     * Ordenação acontece em memória.
     */
    const activeQuery = query(
      collection(db, "Pedidos"),
      where("status", "in", [...ACTIVE_QUERY_STATUSES]),
    );

    const unsubscribe = onSnapshot(
      activeQuery,
      { includeMetadataChanges: true },
      (snapshot) => {
        // Cache parcial ou gravação pendente não pode substituir a fila confirmada.
        if (!subscriptionActive) return;
        if(snapshot.metadata.fromCache){setConfirmedUid(null);setActiveError('Aguardando conexão para confirmar os pedidos.');return;}
        if(snapshot.metadata.hasPendingWrites)return;
        listenerFailed=false;
        serverSnapshotSeen = true;
        recordFirestoreReadEstimate(
          "admin.orders.active",
          snapshot.size,
        );

        const realtime = new Map<string, AdminOrder>();

        for (const doc of snapshot.docs) {
          realtime.set(doc.id, withFulfillment({
            id: doc.id,
            ...(doc.data() as Omit<AdminOrder, "id">),
          }));
        }

        /*
         * Remove versões ativas antigas do bootstrap. Se um pedido
         * saiu da fila ativa, o snapshot é a autoridade dessa fila.
         */
        for (const [id, order] of authoritativeOrdersRef.current) {
          if (ACTIVE_CANONICAL.has(normalizarStatus(order.status))) {
            authoritativeOrdersRef.current.delete(id);
          }
        }

        realtimeOrdersRef.current = realtime;

        const pendingOrders =
          [...realtime.values()].filter(
            isAwaitingCommercialAcceptance,
          );

        raiseAdminAlarm(pendingOrders.map(alarmCandidate));

        if (initializedRef.current) {
          for (const order of realtime.values()) {
            const id = String(order.id);
            const nextStatus = normalizarStatus(order.status);
            const previousStatus = knownActiveStatusRef.current.get(id);
            if (nextStatus === "Pronto" && previousStatus && previousStatus !== "Pronto" && adminNotificationPrefEnabled("readyOrders")) {
              window.dispatchEvent(new CustomEvent("dfl:admin-alert", {
                detail: {
                  id,
                  title: "Pedido pronto para sair",
                  body: adminLocalAlertBody(`${String(order.clienteNome || order.nomeCliente || "Cliente")} · confira na Expedição`),
                  url: `/admin?stage=expedicao&order=${encodeURIComponent(id)}`,
                  tag: `ready-${id}`,
                },
              }));
            }
          }
        }

        window.dispatchEvent(new CustomEvent("dfl:admin-badge", {
          detail: {
            count: [...realtime.values()].filter((order) =>
              isAwaitingCommercialAcceptance(order) || normalizarStatus(order.status) === "Pronto",
            ).length,
          },
        }));

        knownActiveStatusRef.current = new Map(
          [...realtime.values()].map((order) => [
            String(order.id),
            normalizarStatus(order.status),
          ]),
        );
        initializedRef.current = true;

        publish();
        setConfirmedUid(currentUser.uid);
        setActiveError(null);
        setLoading(false);
      },
      (error) => {
        if(!subscriptionActive)return;
        listenerFailed=true;
        listenerDownRef.current=true;
        setConfirmedUid(null);
        setActiveError("Não foi possível atualizar a operação.");
        setLoading(false);
        console.error("[admin/orders] realtime ativo", error);
      },
    );

    const onForegroundPush = (event: Event) => {
      const detail = (event as CustomEvent<{
        type?: string;
        orderId?: string;
        title?: string;
        body?: string;
        tag?: string;
        url?: string;
      }>).detail;

      if (detail?.type !== "admin.new_order" || !detail.orderId) return;
      // Push atrasado nao pode rearmar um pedido ja aceito no snapshot.
      const known = realtimeOrdersRef.current.get(detail.orderId) ??
        authoritativeOrdersRef.current.get(detail.orderId);
      if (!known || !isAwaitingCommercialAcceptance(known)) return;

      raiseAdminAlarm([{
        id: detail.orderId,
        title: detail.title ?? "Novo pedido na cozinha",
        body: detail.body ?? `Pedido #${detail.orderId.slice(-8).toUpperCase()}`,
        tag: detail.tag ?? `new-order-${detail.orderId}`,
        url: detail.url ?? `/admin?stage=cozinha&order=${encodeURIComponent(detail.orderId)}`,
      }]);
    };

    window.addEventListener("dfl:admin-push-foreground", onForegroundPush);

    return () => {
      subscriptionActive = false;
      cancelledRef.current = true;
      window.removeEventListener("dfl:admin-push-foreground", onForegroundPush);
      unsubscribe();
    };
  }, [currentUser, admins, publish, raiseAdminAlarm, silenceAlarm, retryVersion]);

  const fetchHistoryPage = useCallback(async (cursor: string | null) => {
    const token = await currentUser!.getIdToken();
    const params = new URLSearchParams({ mode: "history" });
    if (cursor) params.set("cursor", cursor);
    const response = await fetch(`/api/admin/orders?${params.toString()}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (!response.ok) throw new Error(`ADMIN_HISTORY_HTTP_${response.status}`);
    const payload = await response.json() as { ok?: boolean; orders?: AdminOrder[]; historyCursor?: string | null; historyHasMore?: boolean };
    if (!payload.ok || !Array.isArray(payload.orders)) throw new Error("ADMIN_HISTORY_INVALID");
    return { orders: payload.orders, cursor: typeof payload.historyCursor === "string" ? payload.historyCursor : null, hasMore: payload.historyHasMore === true };
  }, [currentUser]);

  const refreshHistory = useCallback(async () => {
    if (!currentUser || cancelledRef.current || historyBusyRef.current) return;
    historyBusyRef.current = true;
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      const page = await fetchHistoryPage(null);
      if (cancelledRef.current) return;
      for (const [id, order] of authoritativeOrdersRef.current) {
        const status = normalizarStatus(order.status);
        if (status === "Finalizado" || status === "Cancelado") authoritativeOrdersRef.current.delete(id);
      }
      for (const order of page.orders) authoritativeOrdersRef.current.set(String(order.id), order);
      historyCursorRef.current = page.cursor;
      setHistoryHasMore(page.hasMore);
      setHistoryReady(true);
      publish();
    } catch (error) {
      console.error("[admin/orders] refresh histórico:", error);
      setHistoryError("Não foi possível carregar o histórico.");
    } finally {
      historyBusyRef.current = false;
      if (!cancelledRef.current) setHistoryLoading(false);
    }
  }, [currentUser, publish, fetchHistoryPage]);

  const loadMoreHistory = useCallback(async () => {
    if (!currentUser || historyBusyRef.current || !historyHasMore || cancelledRef.current) return;
    historyBusyRef.current = true;
    setHistoryError(null);
    setHistoryLoading(true);
    try {
      // Um trecho sem pedidos encerrados não deve parecer um toque perdido: segue até três trechos.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const page = await fetchHistoryPage(historyCursorRef.current);
        if (cancelledRef.current) return;
        // Por ID: um pedido que mudou entre as páginas não aparece duas vezes.
        for (const order of page.orders) authoritativeOrdersRef.current.set(String(order.id), order);
        historyCursorRef.current = page.cursor;
        setHistoryHasMore(page.hasMore);
        if (page.orders.length || !page.hasMore) break;
      }
      publish();
    } catch (error) {
      console.error("[admin/orders] mais histórico:", error);
      setHistoryError("Não foi possível abrir os próximos pedidos.");
    } finally {
      historyBusyRef.current = false;
      if (!cancelledRef.current) setHistoryLoading(false);
    }
  }, [currentUser, historyHasMore, publish, fetchHistoryPage]);

  const searchHistoryIdentifier = useCallback(async (term: string) => {
    const clean=term.trim(); if(!clean||!currentUser||cancelledRef.current)return;
    setHistorySearchLoading(true);
    try {
      const token=await currentUser.getIdToken();
      const params=new URLSearchParams({mode:"search",q:clean});
      const response=await fetch(`/api/admin/orders?${params.toString()}`,{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});
      if(!response.ok) throw new Error(`ADMIN_HISTORY_SEARCH_HTTP_${response.status}`);
      const payload=await response.json() as {ok?:boolean;orders?:AdminOrder[]};
      if(cancelledRef.current||!payload.ok||!Array.isArray(payload.orders))return;
      for(const order of payload.orders) authoritativeOrdersRef.current.set(String(order.id),order);
      publish();
    } catch(error){console.error("[admin/orders] busca histórica:",error)}
    finally{if(!cancelledRef.current)setHistorySearchLoading(false)}
  },[currentUser,publish]);

  return {
    pedidos: alarmOwnerRef.current===currentUser?.uid?pedidos:[],
    loading,
    activeConfirmed: Boolean(currentUser && confirmedUid===currentUser.uid),
    activeError,
    retryActive,
    historyLoading,
    historyHasMore,
    historyError,
    historyReady,
    historySearchLoading,
    refreshHistory,
    loadMoreHistory,
    searchHistoryIdentifier,
    alarmeAtivo,
    pararAlarme: silenceAlarm,
    reconhecerPedido,
    desfazerReconhecimentoPedido,
  };
}
