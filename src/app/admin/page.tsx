"use client";
import { DflButton } from "@/components/ui/DflButton";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { useDeferredValue, useEffect, useMemo, useRef, useState, Suspense } from "react";
import {
  Activity,
  ArrowLeft,
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Gift,
  Settings,
  History,
  Images,
  Megaphone,
  MessageCircle,
  Printer,
  Search,
  SlidersHorizontal,
  Store,
  Ticket,
  TrendingUp,
  Truck,
  XCircle,
} from "lucide-react";
import { useAuthStore } from "@/store/auth.store";
import { useAdminOrders } from "@/hooks/useAdminOrders";
import { OrderCard,type OrderInspectorTab } from "@/components/layout/OrderCard";
import { prepareOrderSummaryTransition } from "@/lib/rewards";
import { updateOrderStatus } from "@/lib/orderRepository";
import { evaluateStoreStatus } from "@/lib/storeSchedule";
import { useAdminStoreSettings } from "@/hooks/useAdminStoreSettings";
import { normalizarStatus } from "@/lib/orderUtils";
import { imprimirPedido, imprimirPedidoExemplo } from "@/lib/printOrder";
import { adminOrderSearchText, compareOperationalOrders, ageLabel, operationalAttention, orderAgeMinutes, isAwaitingCommercialAcceptance } from "@/lib/adminOrders";
import { orderMatchesStageFocus, stageFocusForTab, type StageFocus } from "@/lib/adminOrderStageFocus";
import { isOverdueScheduledOrder } from "@/lib/scheduledOrderFocus";
import { ScheduledReminderSettings } from "@/components/admin/ScheduledReminderSettings";
import styles from "./admin.module.css";
import { haptic } from "@/lib/haptics";
import { AdminAuthGate } from "@/components/admin/AdminAuthGate";
import { OperationHealthAdmin } from "@/components/admin/OperationHealthAdmin";
import { StoreOperationAdmin } from "@/components/admin/StoreOperationAdmin";
import { AdminSectionBoundary } from "@/components/admin/ui/AdminSectionBoundary";
import { AdminNotificationCenter } from "@/components/admin/AdminNotificationCenter";
import { AdminQuickSwitcher, type AdminQuickTarget } from "@/components/admin/AdminQuickSwitcher";
import { AdminQuickSwitcherWithSources } from "@/components/admin/AdminQuickSwitcherWithSources";
import { AdminQuickStoreControl } from "@/components/admin/AdminQuickStoreControl";
import { useAdminRouteWarmup } from "@/hooks/useAdminRouteWarmup";
import { useAdminFeedback } from "@/components/admin/ui/AdminExperienceProvider";
import { AdminLoadingState } from "@/components/admin/ui/AdminState";


const AdminPanelLoading = () => <AdminLoadingState label="Carregando painel" compact />;

const RelatoriosAdmin = dynamic(() => import("@/components/layout/RelatoriosAdmin").then((mod) => mod.RelatoriosAdmin), { loading: AdminPanelLoading });
const CatalogAdmin = dynamic(() => import("@/components/admin/CatalogAdmin").then((mod) => mod.CatalogAdmin), { loading: AdminPanelLoading });
const SchedulingAdmin = dynamic(() => import("@/components/admin/SchedulingAdmin").then((mod) => mod.SchedulingAdmin), { loading: AdminPanelLoading });
const RewardsAdmin = dynamic(() => import("@/components/admin/RewardsAdmin").then((mod) => mod.RewardsAdmin), { loading: AdminPanelLoading });
const CouponsAdmin = dynamic(() => import("@/components/admin/CouponsAdmin").then((mod) => mod.CouponsAdmin), { loading: AdminPanelLoading });
const CommercialLinksAdmin = dynamic(() => import("@/components/admin/CommercialLinksAdmin").then(mod => mod.CommercialLinksAdmin), {loading: AdminPanelLoading});
const VisualCampaignsAdmin = dynamic(() => import("@/components/admin/VisualCampaignsAdmin").then(mod => mod.VisualCampaignsAdmin), {loading: AdminPanelLoading});
const MediaCenterAdmin = dynamic(() => import("@/components/admin/MediaCenterAdmin").then(mod => mod.MediaCenterAdmin), {loading: AdminPanelLoading});
const PublicPromotionsAdmin = dynamic(() => import("@/components/admin/PublicPromotionsAdmin").then((mod) => mod.PublicPromotionsAdmin), { loading: AdminPanelLoading });
const FirestoreBudgetAdmin = dynamic(() => import("@/components/admin/FirestoreBudgetAdmin").then((mod) => mod.FirestoreBudgetAdmin), { loading: AdminPanelLoading });
const CustomerExperienceAdmin = dynamic(() => import("@/components/admin/CustomerExperienceAdmin").then((mod) => mod.CustomerExperienceAdmin), { loading: AdminPanelLoading });
const FreeDeliveryAdmin = dynamic(() => import("@/components/admin/FreeDeliveryAdmin").then((mod) => mod.FreeDeliveryAdmin), { loading: AdminPanelLoading });
const DeliveryRatesAdmin = dynamic(() => import("@/components/admin/DeliveryRatesAdmin").then((mod) => mod.DeliveryRatesAdmin), { loading: AdminPanelLoading });
const MessagingCenterAdmin = dynamic(() => import("@/components/admin/MessagingCenterAdmin").then((mod) => mod.MessagingCenterAdmin), { loading: AdminPanelLoading });

const ADMINS = [
  "alefejohsefe@gmail.com",
  "kalebhstanley650@gmail.com",
  "contato@dafamilialanches.com.br",
  "carols2maite@gmail.com",
  "degustbolosnopote@gmail.com",
  "viniciusrdefreitas@gmail.com",
];

type Tab = "diretorio" | "preferencias" | "cozinha" | "agendados" | "expedicao" | "concluidos" | "cancelados" | "catalogo" | "operacao" | "agendamentos" | "frete" | "cupons" | "fidelidade" | "campanhas" | "midia" | "mensageria" | "gestao" | "relatorios";
type ServiceFilter = "todos" | "delivery" | "pickup";

const normalizeSearch = (value: unknown) =>
  String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();


type AdminIconName =
  | "orders"
  | "kitchen"
  | "dispatch"
  | "calendar"
  | "history"
  | "management"
  | "health"
  | "store"
  | "bell"
  | "search";

function AdminIcon({ name }: { name: AdminIconName }) {
  const props = { size: 19, strokeWidth: 1.8, "aria-hidden": true as const };

  if (name === "orders") return <ClipboardList {...props} />;
  if (name === "kitchen") return <ChefHat {...props} />;
  if (name === "dispatch") return <Truck {...props} />;
  if (name === "calendar") return <CalendarDays {...props} />;
  if (name === "history") return <History {...props} />;
  if (name === "management") return <SlidersHorizontal {...props} />;
  if (name === "health") return <Activity {...props} />;
  if (name === "store") return <Store {...props} />;
  if (name === "bell") return <Bell {...props} />;
  return <Search {...props} />;
}

function AdminPageContent() {
  const searchParams = useSearchParams();
  const { currentUser, loading: authLoading } = useAuthStore();
  // DFL-R85-ADMIN-UX: medidas locais, sem dados pessoais nem trafego adicional.
  useEffect(() => {
    if (typeof performance === "undefined") return;
    if (!performance.getEntriesByName("dfl-admin-mounted", "mark").length) performance.mark("dfl-admin-mounted");
  }, []);
  const {
    pedidos,
    loading,
    activeConfirmed,
    activeError,
    retryActive,
    historyLoading,
    historyHasMore,
    historyError,
    historySearchLoading,
    refreshHistory,
    loadMoreHistory,
    searchHistoryIdentifier,
    alarmeAtivo,
    pararAlarme,
    reconhecerPedido,
    desfazerReconhecimentoPedido,
  } = useAdminOrders(currentUser, ADMINS);
  const ordersReady = !loading && activeConfirmed;
  const [tab, setTab] = useState<Tab>("cozinha");
  useEffect(() => {
    if (!authLoading && typeof performance !== "undefined" && !performance.getEntriesByName("dfl-admin-auth-ready", "mark").length) {
      performance.mark("dfl-admin-auth-ready");
    }
  }, [authLoading]);
  useEffect(() => {
    if (!authLoading && currentUser && !loading && typeof performance !== "undefined" && !performance.getEntriesByName("dfl-admin-orders-ready", "mark").length) {
      performance.mark("dfl-admin-orders-ready");
    }
  }, [authLoading, currentUser, loading]);
  const authorized = Boolean(currentUser?.email && ADMINS.includes(currentUser.email));
  const { settings: adminStoreSettings,ready:storeReady,error:storeError } = useAdminStoreSettings(authorized);
  const storeConfirmed=storeReady&&!storeError;
  const storeStatus = useMemo(() => evaluateStoreStatus(adminStoreSettings), [adminStoreSettings]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false);
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [quickEverOpened, setQuickEverOpened] = useState(false);
  useEffect(() => { if (quickSwitcherOpen) setQuickEverOpened(true); }, [quickSwitcherOpen]);
  const [storeQuickOpen, setStoreQuickOpen] = useState(false);
  const [density, setDensity] = useState<"compact" | "comfortable">("comfortable");
  useEffect(() => { try { if (localStorage.getItem("dfl-admin-density-v1") === "compact") setDensity("compact"); } catch { /* opcional */ } }, []);
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>("todos");
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [stageFocus, setStageFocus] = useState<StageFocus>("all");
  const [scheduledOverdueOnly, setScheduledOverdueOnly] = useState(false);
  const { show: showFeedback } = useAdminFeedback();
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [optimisticStatuses, setOptimisticStatuses] = useState<Record<string, string>>({});
  const actionLocksRef = useRef<Set<string>>(new Set());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [inspectorSelection,setInspectorSelection]=useState<{id:string;tab:OrderInspectorTab;request:number}>({id:"",tab:"resumo",request:0});
  const [unreadStages, setUnreadStages] = useState({ cozinha: false, expedicao: false });
  const previousStageCounts = useRef<{ cozinha: number; expedicao: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const urlOrderAppliedRef = useRef<string>("");

  // V87 R3: um único listener de teclado enquanto o Admin está montado.
  useEffect(() => {
    const onQuickShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setQuickSwitcherOpen(true);
      }
    };
    window.addEventListener("keydown", onQuickShortcut);
    return () => window.removeEventListener("keydown", onQuickShortcut);
  }, []);

  useEffect(() => {
    const requestedStage = searchParams.get("stage");
    const requestedOrder = searchParams.get("order");
    const allowedStages: Tab[] = ["cozinha", "agendados", "expedicao", "concluidos", "cancelados", "catalogo"];

    if (requestedStage && allowedStages.includes(requestedStage as Tab)) {
      setTab(requestedStage as Tab);
      setAttentionOnly(false);
    }

    if (requestedOrder && urlOrderAppliedRef.current !== requestedOrder) {
      urlOrderAppliedRef.current = requestedOrder;
      setSelectedOrderId(requestedOrder);
    }
  }, [searchParams]);

  useEffect(() => {
    // Relogio de atencao: pausa em segundo plano e recupera na volta.
    const updateClock = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const timer = window.setInterval(updateClock, 60000);
    document.addEventListener("visibilitychange", updateClock);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", updateClock);
    };
  }, []);


  useEffect(() => {
    if (tab !== "concluidos" && tab !== "cancelados") return;
    void refreshHistory();
  }, [tab, refreshHistory]);
  useEffect(() => {
    if (tab !== "concluidos" && tab !== "cancelados") return;
    const term=search.trim(); if(term.length<4)return;
    const timer=window.setTimeout(()=>void searchHistoryIdentifier(term),550);
    return ()=>window.clearTimeout(timer);
  },[tab,search,searchHistoryIdentifier]);

  const operationalPedidos = useMemo(
    () => pedidos.map((pedido) => {
      const optimistic = optimisticStatuses[String(pedido.id)];

      if (
        !optimistic ||
        normalizarStatus(pedido.status) === optimistic
      ) {
        return pedido;
      }

      return {
        ...pedido,
        status: optimistic,
      };
    }),
    [pedidos, optimisticStatuses],
  );

  useEffect(() => {
    setOptimisticStatuses((current) => {
      let changed = false;
      const next = { ...current };

      for (const pedido of pedidos) {
        const id = String(pedido.id);
        const expected = current[id];

        if (
          expected &&
          normalizarStatus(pedido.status) === expected
        ) {
          delete next[id];
          changed = true;
        }
      }

      return changed ? next : current;
    });
  }, [pedidos]);

  const updateStatus = async (
    id: string,
    status: string,
    pedido?: Record<string, unknown>,
    cancellation?: Parameters<typeof updateOrderStatus>[0]["cancellation"],
  ) => {
    const locks = actionLocksRef.current;

    // Lock síncrono: impede dois taps antes mesmo do React rerenderizar.
    if (locks.has(id)) return;
    locks.add(id);

    const nextLabel = status === "Aceito" ? "Aceito" : normalizarStatus(status);
    const previousLabel = normalizarStatus(
      typeof pedido?.status === "string"
        ? pedido.status
        : undefined,
    );

    if (
      pedido &&
      status !== "Aceito" &&
      previousLabel !== nextLabel
    ) {
      setOptimisticStatuses((current) => ({
        ...current,
        [id]: nextLabel,
      }));
    }

    const alarmAcknowledged =
      previousLabel === "Pendente";

    if (alarmAcknowledged) {
      reconhecerPedido(id);
    } else if (previousLabel === "Agendado") {
      pararAlarme();
    }

    setUpdatingOrderId(id);
    const statusFeedbackKey = `admin-status-${id}`;
    showFeedback({
      key: statusFeedbackKey,
      tone: "progress",
      title: "Atualizando pedido",
      message: status === "Aceito" ? "Registrando aceite; preparo ainda nao iniciado…" : `Movendo o pedido para ${nextLabel}…`,
    });
    // R101: a acao aparece imediatamente na fila; nunca anunciar sucesso
    // antes do commit. A mensagem de espera nao faz consultas extras.
    const slowConfirmationTimer = window.setTimeout(() => {
      showFeedback({
        key: statusFeedbackKey,
        tone: "progress",
        title: "Confirmando na nuvem",
        message: "A etapa ja aparece na fila. Aguardando gravacao segura; nao toque novamente.",
      });
    }, 1600);
    haptic("step");

    try {
      const rewardPlan =
        pedido &&
        (
          nextLabel === "Finalizado" ||
          nextLabel === "Cancelado"
        )
          ? await prepareOrderSummaryTransition(
              pedido,
              nextLabel,
            )
          : null;

      const result = await updateOrderStatus({
        orderId: id,
        nextStatus: status,
        pickup: pedido?.tipoEntrega === "pickup",
        rewardPlan,
        ...(cancellation ? { cancellation } : {}),
      });

      showFeedback({
        tone: result.changed ? "success" : "info",
        title: result.rewardAwarded
          ? "Pedido concluído + fidelidade"
          : result.changed
            ? "Pedido atualizado"
            : "Etapa já confirmada",
        message: result.rewardAwarded
          ? "Pedido concluído e benefício de fidelidade liberado."
          : result.changed
            ? (status === "Aceito" ? "Pedido aceito. Toque em Iniciar preparo quando a cozinha comecar." : `Pedido atualizado para ${nextLabel}.`)
            : "Este pedido já estava nesta etapa.",
      });

      haptic("success");

      // O snapshot autoritativo deve substituir o estado otimista rapidamente.
      // Este timeout impede override visual preso em caso de conectividade ruim.
      window.setTimeout(() => {
        setOptimisticStatuses((current) => {
          if (!(id in current)) return current;

          const next = { ...current };
          delete next[id];
          return next;
        });
      }, 5000);
      return true;
    } catch (error) {
      if (alarmAcknowledged) {
        desfazerReconhecimentoPedido(id);
      }

      setOptimisticStatuses((current) => {
        if (!(id in current)) return current;

        const next = { ...current };
        delete next[id];
        return next;
      });

      console.error(error);

      const message =
        error instanceof Error
          ? error.message
          : "";

      if (
        message.startsWith(
          "ORDER_STATUS_CONFLICT:",
        )
      ) {
        const transition = message.slice(
          "ORDER_STATUS_CONFLICT:".length,
        );

        const current =
          transition.split("->")[0] || "";

        showFeedback({
          tone: "info",
          title: "Fila sincronizada",
          message: current
            ? `Pedido já está em "${current}". A fila foi atualizada com o estado mais recente.`
            : "O pedido mudou de etapa em outro fluxo. A fila foi atualizada.",
        });
      } else {
        showFeedback({
          tone: "error",
          title: "Não foi possível atualizar",
          message: message
            ? `O pedido foi preservado. ${message.slice(0, 180)}`
            : "O pedido foi preservado. Tente novamente em instantes.",
        });
      }

      haptic("error");
      return false;
    } finally {
      window.clearTimeout(slowConfirmationTimer);
      locks.delete(id);

      setUpdatingOrderId(
        (current) =>
          current === id
            ? null
            : current,
      );
    }
  };

  const overdueScheduledCount = useMemo(() => operationalPedidos.filter((p) => isOverdueScheduledOrder(normalizarStatus(p.status), p.scheduledFor, now)).length, [operationalPedidos, now]);
  const counts = useMemo(() => ({
    pendentes: operationalPedidos.filter(isAwaitingCommercialAcceptance).length,
    producao: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Em Produção",
    ).length,
    agendados: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Agendado",
    ).length,
    prontos: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Pronto",
    ).length,
    rota: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Saiu para Entrega",
    ).length,
    cozinha: operationalPedidos.filter((p) =>
      ["Pendente", "Em Produção"].includes(
        normalizarStatus(p.status),
      ),
    ).length,
    expedicao: operationalPedidos.filter((p) =>
      ["Pronto", "Saiu para Entrega"].includes(
        normalizarStatus(p.status),
      ),
    ).length,
    concluidos: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Finalizado",
    ).length,
    cancelados: operationalPedidos.filter(
      (p) => normalizarStatus(p.status) === "Cancelado",
    ).length,
    attention: operationalPedidos.filter(
      (p) => Boolean(operationalAttention(p, now)),
    ).length,
  }), [operationalPedidos, now]);

  useAdminRouteWarmup(counts.pendentes);

  useEffect(() => {
    const previous = previousStageCounts.current;
    if (previous) {
      if (counts.cozinha > previous.cozinha && tab !== "cozinha") {
        setUnreadStages((value) => ({ ...value, cozinha: true }));
      }
      if (counts.expedicao > previous.expedicao && tab !== "expedicao") {
        setUnreadStages((value) => ({ ...value, expedicao: true }));
      }
    }
    previousStageCounts.current = { cozinha: counts.cozinha, expedicao: counts.expedicao };
  }, [counts.cozinha, counts.expedicao, tab]);

  useEffect(() => {
    if (tab === "cozinha") setUnreadStages((value) => value.cozinha ? ({ ...value, cozinha: false }) : value);
    if (tab === "expedicao") setUnreadStages((value) => value.expedicao ? ({ ...value, expedicao: false }) : value);
  }, [tab]);

  const visibleStageFocus = stageFocusForTab(stageFocus, tab);
  const filtered = useMemo(() => {
    const term = normalizeSearch(deferredSearch);
    return operationalPedidos
      .filter((pedido) => {
        const status = normalizarStatus(pedido.status);
        const inTab = attentionOnly
          ? ["Pendente", "Em Produção", "Pronto", "Saiu para Entrega"].includes(status)
          : tab === "cozinha" ? ["Pendente", "Em Produção"].includes(status) :
          tab === "agendados" ? status === "Agendado" :
          tab === "expedicao" ? ["Pronto", "Saiu para Entrega"].includes(status) :
          tab === "concluidos" ? status === "Finalizado" :
          tab === "cancelados" ? status === "Cancelado" :
          false;
        if (!inTab) return false;
        if (!orderMatchesStageFocus(visibleStageFocus, status)) return false;
        if (tab === "agendados" && scheduledOverdueOnly && !isOverdueScheduledOrder(status, pedido.scheduledFor, now)) return false;
        if (serviceFilter === "pickup" && pedido.tipoEntrega !== "pickup") return false;
        if (serviceFilter === "delivery" && pedido.tipoEntrega === "pickup") return false;
        if (attentionOnly && !operationalAttention(pedido, now)) return false;
        if (term && !adminOrderSearchText(pedido).includes(term)) return false;
        return true;
      })
      .sort(compareOperationalOrders);
  }, [operationalPedidos, deferredSearch, tab, serviceFilter, attentionOnly, visibleStageFocus, now, scheduledOverdueOnly]);

  const queueDensity =
    filtered.length >= 9
      ? "rush"
      : filtered.length >= 5
        ? "compact"
        : "comfortable";

  const priorityOrder = useMemo(() =>
    operationalPedidos
      .filter((pedido) =>
        ["Pendente", "Em Produção", "Pronto", "Saiu para Entrega"].includes(
          normalizarStatus(pedido.status),
        ) && Boolean(operationalAttention(pedido, now)))
      .sort((a, b) => (orderAgeMinutes(b, now) ?? 0) - (orderAgeMinutes(a, now) ?? 0))[0] ?? null,
    [operationalPedidos, now]
  );

  const selectedOrder = useMemo(
    () =>
      operationalPedidos.find(
        (pedido) => String(pedido.id) === String(selectedOrderId || ""),
      ) ?? null,
    [operationalPedidos, selectedOrderId],
  );

  useEffect(() => {
    if (!selectedOrder) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !updatingOrderId) setSelectedOrderId(null);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedOrder, updatingOrderId]);

  // O inspetor recebe foco ao abrir e devolve ao comando original ao fechar.
  // Hook antes dos retornos de auth/loading: ordem estavel em todas as renderizacoes.
  useEffect(() => {
    if (!selectedOrderId) return;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const animation = window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('[data-admin-inspector-close="true"]')?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(animation);
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, [selectedOrderId]);

  // DFL-R71-AUTH-RESTORE: nao mostrar Google enquanto Firebase restaura a sessao.
  if (authLoading) {
    return <div className={styles.statePage} role="status" aria-live="polite" aria-busy="true"><AdminLoadingState label="Restaurando sua sessão segura…" /></div>;
  }
  if (!currentUser) {
    return <AdminAuthGate />;
  }

  if (!authorized) {
    return (
      <AdminAuthGate
        deniedEmail={currentUser.email}
      />
    );
  }
  // DFL-R84-ADMIN-STARTUP: usa o estado existente, sem consultas ou temporizadores extras.
  // Shell and independent management tools remain available during order bootstrap.

  const tabItems: Array<[Tab, string, number | null]> = [
    ["cozinha", "Cozinha", counts.cozinha],
    ["agendados", "Agendados", counts.agendados],
    ["expedicao", "Expedição", counts.expedicao],
    ["concluidos", "Concluídos", counts.concluidos],
    ["cancelados", "Cancelados", counts.cancelados],
    ["catalogo", "Cardápio", null],
    ["operacao", "Funcionamento", null],
    ["agendamentos", "Agendamentos", null],
    ["frete", "Entrega & frete", null],
    ["cupons", "Cupons", null],
    ["campanhas", "Campanhas visuais", null],
    ["midia", "Central de mídia", null],
    ["fidelidade", "Fidelidade", null],
    ["mensageria", "Mensageria", null],
    ["relatorios", "Relatórios", null],
  ];

  const isOrderTab = ["cozinha", "agendados", "expedicao", "concluidos", "cancelados"].includes(tab);

  const nextOpenLabel =
    "nextOpenLabel" in storeStatus &&
    typeof storeStatus.nextOpenLabel === "string"
      ? storeStatus.nextOpenLabel
      : "";

  const storeDetail =
    !storeStatus.isOpen && nextOpenLabel
      ? `Abre ${nextOpenLabel}`
      : storeStatus.message;

  const storeState = !storeConfirmed?{label:"Não confirmada",tone:"maintenance",detail:"Aguardando confirmação do funcionamento na nuvem."}:storeStatus.mode === "test_open"
    ? { label: "Manutenção", tone: "maintenance", detail: storeStatus.message }
    : storeStatus.mode === "platforms_pickup_only"
      ? { label: "Modo Plataformas", tone: storeStatus.isOpen ? "open" : "closed", detail: storeStatus.message }
      : storeStatus.isOpen
      ? {
          label: "Aberta",
          tone: "open",
          detail:
            storeStatus.source === "manual"
              ? "Abertura manual"
              : "Atendimento em andamento",
        }
      : { label: "Fechada", tone: "closed", detail: storeDetail };
  const managementActive = ["diretorio","preferencias","cancelados","catalogo","operacao","agendamentos","frete","cupons","campanhas","midia","fidelidade","mensageria","gestao","relatorios"].includes(tab);
  const activeOrders = counts.cozinha + counts.agendados + counts.expedicao;

  const queueContext = (() => {
    if (attentionOnly) {
      return {
        eyebrow: "ATENÇÃO",
        title: "Pedidos que pedem ação",
        detail: counts.attention > 0
          ? `${counts.attention} ${counts.attention === 1 ? "pedido precisa" : "pedidos precisam"} de atenção agora.`
          : "Nenhum pedido precisa de atenção agora.",
      };
    }

    if (tab === "cozinha") {
      return {
        eyebrow: "OPERAÇÃO",
        title: "Cozinha",
        detail: counts.cozinha > 0
          ? `${counts.pendentes} novo(s) · ${counts.producao} em preparo`
          : "",
      };
    }

    if (tab === "agendados") {
      return {
        eyebrow: "AGENDA",
        title: "Agendados",
        detail: counts.agendados > 0
          ? `${counts.agendados} ${counts.agendados === 1 ? "pedido programado" : "pedidos programados"}`
          : "Nenhum pedido futuro aguardando produção.",
      };
    }

    if (tab === "expedicao") {
      return {
        eyebrow: "SAÍDA",
        title: "Expedição",
        detail: counts.expedicao > 0
          ? `${counts.prontos} pronto(s) · ${counts.rota} em rota`
          : "Nenhum pedido aguardando saída ou em rota.",
      };
    }

    if (tab === "concluidos") {
      return {
        eyebrow: "HISTÓRICO",
        title: "Concluídos",
        detail: "Pedidos finalizados carregados no histórico.",
      };
    }

    return {
      eyebrow: "HISTÓRICO",
      title: "Cancelados",
      detail: "Pedidos cancelados carregados no histórico.",
    };
  })();
  const currentMoment = new Date(now);
  const desktopDate = new Intl.DateTimeFormat("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "long",
  }).format(currentMoment).replace(".", "");
  // Cabecalho do celular: data curta ("sex, 18/12") para nao cortar o horario.
  const mobileDate = (() => {
    const parts = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).formatToParts(currentMoment);
    const pick = (type: string) => parts.find((part) => part.type === type)?.value.replace(".", "") ?? "";
    return `${pick("weekday")}, ${pick("day")}/${pick("month")}`;
  })();
  const desktopTime = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(currentMoment);
  const adminInitial = String(currentUser.email || "A").trim().charAt(0).toUpperCase() || "A";

  return (
    <main className={styles.page}>
      <aside className={styles.desktopRail} aria-label="Navegação administrativa">
        <div className={styles.railBrand}>
          <div className={styles.railMark} aria-hidden="true" />
          <div>
            <strong>DA FAMÍLIA</strong>
            <span>LANCHES</span>
          </div>
        </div>

        <nav className={styles.railNav}>
          <button type="button" data-active={isOrderTab} onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="orders" /></span>
            <span>Pedidos</span>
            {activeOrders > 0 && <b>{activeOrders}</b>}
          </button>
          <button type="button" data-stage-active={tab === "cozinha"} data-unread={unreadStages.cozinha} onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="kitchen" /></span>
            <span>Cozinha</span>
            {counts.cozinha > 0 && <b>{!ordersReady?"—":counts.cozinha}</b>}
          </button>
          <button type="button" data-stage-active={tab === "agendados"} onClick={() => { setTab("agendados"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="calendar" /></span>
            <span>Agendados</span>
            {counts.agendados > 0 && <b>{!ordersReady?"—":counts.agendados}</b>}
          </button>
          <button type="button" data-stage-active={tab === "expedicao"} data-unread={unreadStages.expedicao} onClick={() => { setTab("expedicao"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="dispatch" /></span>
            <span>Expedição</span>
            {counts.expedicao > 0 && <b>{!ordersReady?"—":counts.expedicao}</b>}
          </button>
          <button type="button" data-stage-active={tab === "concluidos"} onClick={() => { setTab("concluidos"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="history" /></span>
            <span>Histórico</span>
          </button>
          <button type="button" data-active={managementActive && tab !== "gestao"} onClick={() => { setTab("diretorio"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="management" /></span>
            <span>Gestão</span>
          </button>
          <button type="button" data-active={tab === "mensageria"} onClick={() => { setTab("mensageria"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="bell" /></span>
            <span>Mensageria</span>
          </button>
          <button type="button" data-active={tab === "gestao"} onClick={() => { setTab("gestao"); setAttentionOnly(false); }}>
            <span className={styles.railIcon}><AdminIcon name="health" /></span>
            <span>Saúde da operação</span>
          </button>
        </nav>

        <button type="button" className={styles.railStatus} data-tone={storeState.tone} onClick={() => setTab("operacao")}>
          <i />
          <span>
            <b>Loja {storeState.label}</b>
            <small>{storeState.detail}</small>
          </span>
        </button>
      </aside>

      <div className={styles.workspace} data-mode={isOrderTab ? "operation" : "management"} data-r37-stage={tab} data-density={density}>
        {alarmeAtivo && (
          <button className={styles.alarm} onClick={pararAlarme}>
            NOVO PEDIDO <span>toque para silenciar</span>
          </button>
        )}

        <header className={styles.desktopToolbar}>
          <div className={styles.toolbarLeft}>
            <button
              type="button"
              className={styles.storeControl}
              data-tone={storeState.tone}
              onClick={() => { haptic("step"); setStoreQuickOpen(true); }}
              aria-label={`Loja ${storeState.label}. ${storeState.detail}`}
              title={storeState.detail}
            >
              <span className={styles.storeIcon}><AdminIcon name="store" /></span>
              <b>{storeState.label}</b>
              <span className={styles.storeChevron}>⌄</span>
            </button>
            <div className={styles.clock}>
              <span>{desktopDate}</span>
              <i />
              <b>{desktopTime}</b>
            </div>
          </div>

          <div className={styles.toolbarRight}>
            <button type="button" className={styles.quickJumpTrigger} onClick={() => { haptic("step"); setQuickSwitcherOpen(true); }} aria-label="Acesso rápido às ferramentas do Admin" aria-keyshortcuts="Control+K Meta+K"><Search size={17}/><span>Acesso rápido</span><kbd>Ctrl K</kbd></button>
            <button
              type="button"
              className={styles.notificationButton}
              data-active={counts.attention > 0}
              onClick={() => setNotificationCenterOpen(true)}
              aria-label={counts.attention > 0 ? `Abrir notificações. ${counts.attention} pedidos precisam de atenção` : "Abrir central de notificações"}
            >
              <AdminIcon name="bell" />
              {counts.attention > 0 && <b>{counts.attention}</b>}
            </button>
            <div className={styles.adminIdentity}>
              <span>{adminInitial}</span>
              <div>
                <b>Admin</b>
                <small>{currentUser.email}</small>
              </div>
            </div>
          </div>
        </header>

        <header className={styles.mobileTopbar}>
          <div className={styles.mobileBrand}>
            <div className={styles.mobileBrandMark} aria-hidden="true" />
            <span><strong>DA FAMÍLIA</strong><small>{mobileDate} · {desktopTime}</small></span>
          </div>
          <div className={styles.mobileTopActions}>
            <button type="button" className={styles.quickJumpMobile} onClick={() => { haptic("step"); setQuickSwitcherOpen(true); }} aria-label="Buscar ferramentas do Admin"><Search size={18}/></button>
            <button type="button" className={styles.mobileBell} data-active={counts.attention > 0} onClick={() => setNotificationCenterOpen(true)} aria-label={counts.attention > 0 ? `Abrir notificações. ${counts.attention} pedidos precisam de atenção` : "Abrir central de notificações"}>
              <AdminIcon name="bell" />{counts.attention > 0 && <b>{counts.attention}</b>}
            </button>
          <button
            type="button"
            className={styles.mobileStore}
            data-tone={storeState.tone}
            onClick={() => { haptic("step"); setStoreQuickOpen(true); }}
            aria-label={`Loja ${storeState.label}. ${storeState.detail}`}
          >
            <i />
            <span><b>{storeState.label}</b><small>{!storeConfirmed?"conferindo":storeStatus.mode === "test_open" ? "teste" : storeStatus.source === "manual" ? "manual" : "agenda"}</small></span>
          </button>
          </div>
        </header>

        {/* O painel de gestao deve abrir diretamente nas ferramentas, sem repetir cards da cozinha. */}
        {isOrderTab && ordersReady && <>
        <section
          className={styles.operationHero}
          data-tone={storeState.tone}
          data-attention={counts.attention > 0}
          data-idle={activeOrders === 0 && counts.attention === 0}
        >
          <div className={styles.operationHeroMain}>
            <span className={styles.operationEyebrow}>
              {counts.attention > 0 ? "ATENÇÃO AGORA" : activeOrders > 0 ? "OPERAÇÃO AGORA" : "OPERAÇÃO TRANQUILA"}
            </span>

            <div className={styles.operationHeroTitle}>
              <strong>
                {counts.attention > 0
                  ? `${counts.attention} ${counts.attention === 1 ? "pedido precisa" : "pedidos precisam"} de ação`
                  : activeOrders > 0
                    ? `${activeOrders} ${activeOrders === 1 ? "pedido ativo" : "pedidos ativos"}`
                    : "Fila zerada"}
              </strong>
            </div>

            <small>
              {counts.attention > 0 && priorityOrder
                ? `${String(priorityOrder.userName || priorityOrder.nomeCliente || priorityOrder.customerName || "Pedido")} · ${ageLabel(priorityOrder)}`
                : storeState.detail}
            </small>

            <button
              type="button"
              className={styles.operationHeroSignal}
              data-attention={counts.attention > 0}
              disabled={!priorityOrder}
              onClick={() => {
                if (!priorityOrder) return;
                setAttentionOnly(true);
                setSelectedOrderId(String(priorityOrder.id));
              }}
            >
              <span>
                {counts.attention > 0 ? "PRIORIDADE" : storeStatus.isOpen ? "FLUXO SOB CONTROLE" : "STATUS DA LOJA"}
              </span>
              <strong>
                {counts.attention > 0
                  ? "Abrir pedido que precisa de atenção"
                  : activeOrders > 0
                    ? `${counts.producao} preparando · ${counts.prontos} pronto(s) · ${counts.rota} em rota`
                    : "Aguardando novos pedidos"}
              </strong>
            </button>
          </div>

          <div className={styles.operationHeroStats} aria-label="Distribuição da operação">
            <button type="button" onClick={() => { setTab("cozinha"); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setScheduledOverdueOnly(false); setStageFocus("pendentes"); setSelectedOrderId(null); requestAnimationFrame(() => document.getElementById("dfl-admin-order-queue")?.scrollIntoView({behavior:"smooth",block:"start"})); }}>
              <b>{counts.pendentes}</b><span>Novos</span>
            </button>
            <button type="button" onClick={() => { setTab("cozinha"); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setScheduledOverdueOnly(false); setStageFocus("producao"); setSelectedOrderId(null); requestAnimationFrame(() => document.getElementById("dfl-admin-order-queue")?.scrollIntoView({behavior:"smooth",block:"start"})); }}>
              <b>{counts.producao}</b><span>Preparo</span>
            </button>
            <button type="button" onClick={() => { setTab("expedicao"); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setScheduledOverdueOnly(false); setStageFocus("prontos"); setSelectedOrderId(null); requestAnimationFrame(() => document.getElementById("dfl-admin-order-queue")?.scrollIntoView({behavior:"smooth",block:"start"})); }}>
              <b>{counts.prontos}</b><span>Prontos</span>
            </button>
            <button type="button" onClick={() => { setTab("expedicao"); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setScheduledOverdueOnly(false); setStageFocus("rota"); setSelectedOrderId(null); requestAnimationFrame(() => document.getElementById("dfl-admin-order-queue")?.scrollIntoView({behavior:"smooth",block:"start"})); }}>
              <b>{counts.rota}</b><span>Em rota</span>
            </button>
          </div>
        </section>

        {/* R21: painel montado em todas as abas para nao perder os avisos internos. */}
        <ScheduledReminderSettings alwaysShow={tab === "agendados"} orders={operationalPedidos} onOpenSchedules={() => {
          setTab("agendados"); setAttentionOnly(false); setScheduledOverdueOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setStageFocus("all"); setSelectedOrderId(null);
        }} />
        {overdueScheduledCount > 0 && (
          <section className={styles.scheduledPriorityBanner} role="status" aria-label="Agendamentos que chegaram ao horário">
            <div><strong>{overdueScheduledCount} {overdueScheduledCount === 1 ? "agendamento precisa de conferência" : "agendamentos precisam de conferência"}</strong><span>O horário previsto chegou. Confira a fila para iniciar o preparo quando apropriado.</span></div>
            <button type="button" onClick={() => { setTab("agendados"); setScheduledOverdueOnly(true); setAttentionOnly(false); setServiceFilter("todos"); setStageFocus("all"); setSearch(""); setSearchOpen(false); setSelectedOrderId(null); }}>
              Ver agendamentos
            </button>
          </section>
        )}
        {counts.attention > 0 && (
        <details className={styles.r55StatsDisclosure}>
          <summary>{counts.attention === 1 ? "1 alerta · ver indicadores detalhados" : `${counts.attention} alertas · ver indicadores detalhados`}</summary>
        <section className={styles.overviewGrid} aria-label="Visão geral da operação">
          <button
            type="button"
            className={`${styles.metricCard} ${styles.metricLead}`}
            onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}
          >
            <span className={styles.metricIcon}><AdminIcon name="orders" /></span>
            <b>{activeOrders}</b>
            <strong>Pedidos em andamento</strong>
            <small data-attention={counts.attention > 0}>
              {counts.attention > 0 ? `${counts.attention} precisam de atenção` : "Fila sob controle"}
            </small>
          </button>

          <button type="button" className={styles.metricCard} onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}>
            <span className={styles.metricIcon}><AdminIcon name="history" /></span>
            <b>{counts.pendentes}</b>
            <strong>Novos</strong>
            <small>{counts.pendentes > 0 ? "Aguardando aceite" : "Sem pendências"}</small>
          </button>

          <button type="button" className={styles.metricCard} onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}>
            <span className={styles.metricIcon}><AdminIcon name="kitchen" /></span>
            <b>{counts.producao}</b>
            <strong>Em preparo</strong>
            <small>{counts.producao > 0 ? "Na cozinha" : "Sem pedidos"}</small>
          </button>

          <button type="button" className={styles.metricCard} onClick={() => { setTab("agendados"); setAttentionOnly(false); }}>
            <span className={styles.metricIcon}><AdminIcon name="calendar" /></span>
            <b>{ordersReady?counts.agendados:"—"}</b>
            <strong>Agendados</strong>
            <small>{counts.agendados > 0 ? "Pedidos futuros" : "Agenda livre"}</small>
          </button>

          <button type="button" className={styles.metricCard} onClick={() => { setTab("expedicao"); setAttentionOnly(false); }}>
            <span className={styles.metricIcon}><AdminIcon name="orders" /></span>
            <b>{counts.prontos}</b>
            <strong>Prontos</strong>
            <small>{counts.prontos > 0 ? "Aguardando expedição" : "Sem pedidos"}</small>
          </button>

          <button type="button" className={styles.metricCard} onClick={() => { setTab("expedicao"); setAttentionOnly(false); }}>
            <span className={styles.metricIcon}><AdminIcon name="dispatch" /></span>
            <b>{counts.rota}</b>
            <strong>Em rota</strong>
            <small>{counts.rota > 0 ? "Com entregadores" : "Sem entregas"}</small>
          </button>
        </section>
        </details>
        )}
        </>}

        <section className={styles.operationBar}>
          <nav className={styles.primaryNav} aria-label="Operação">
            <button
              type="button"
              data-active={tab === "cozinha"}
              data-unread={unreadStages.cozinha}
              onClick={() => { setTab("cozinha"); setAttentionOnly(false); }}
            >
              <AdminIcon name="kitchen" />
              <span>Cozinha</span>
              <b>{ordersReady?counts.cozinha:"—"}</b>
            </button>
            <button
              type="button"
              data-active={tab === "agendados"}
              onClick={() => { setTab("agendados"); setAttentionOnly(false); }}
            >
              <AdminIcon name="calendar" />
              <span>Agendados</span>
              <b>{ordersReady?counts.agendados:"—"}</b>
            </button>
            <button
              type="button"
              data-active={tab === "expedicao"}
              data-unread={unreadStages.expedicao}
              onClick={() => { setTab("expedicao"); setAttentionOnly(false); }}
            >
              <AdminIcon name="dispatch" />
              <span>Expedição</span>
              <b>{ordersReady?counts.expedicao:"—"}</b>
            </button>
            <button
              type="button"
              data-active={tab === "concluidos"}
              onClick={() => { setTab("concluidos"); setAttentionOnly(false); }}
            >
              <AdminIcon name="history" />
              <span>Histórico</span>
              <b>{!ordersReady?"—":counts.concluidos}</b>
            </button>
            <button
              type="button"
              data-active={managementActive}
              onClick={() => {
                setTab("diretorio"); setAttentionOnly(false);
                window.requestAnimationFrame(() =>
                  document.getElementById("admin-management")?.scrollIntoView({ behavior: "smooth", block: "nearest" })
                );
              }}
            >
              <AdminIcon name="management" />
              <span>Gestão</span>
            </button>
          </nav>

          {isOrderTab ? (
            <label className={styles.desktopSearch}>
              <AdminIcon name="search" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar pedido, cliente..."
              />
              {search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca">×</button>}
            </label>
          ) : (
            <div className={styles.managementContext}>
              <span>GESTÃO DA LOJA</span>
              <b>{storeState.label}</b>
            </div>
          )}
        </section>

        {managementActive && tab !== "diretorio" && (
          <section id="admin-management" className={styles.r64ManagementSwitch} aria-label="Gestão da loja">
            <button type="button" className={styles.directoryBack} onClick={() => { haptic("step"); setTab("diretorio"); setAttentionOnly(false); }}>
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Gestão</span>
            </button>
            <div className={styles.r64ManagementCurrent}>
              <div className={styles.r64ManagementTitle}>
                <span>GESTÃO DA LOJA</span>
                <strong>{tab === "operacao" ? "Loja e horários" : tab === "frete" ? "Entrega e taxas" : tab === "catalogo" ? "Cardápio" : tab === "campanhas" ? "Campanhas visuais" : tab === "mensageria" ? "Mensageria" : tab === "preferencias" ? "Preferências" : tab === "gestao" ? "Saúde da operação" : tab === "relatorios" ? "Relatórios" : tabItems.find(([key]) => key === tab)?.[1] || "Ferramentas"}</strong>
              </div>
            </div>
          </section>
        )}

        {tab === "diretorio" ? (
          <section id="admin-management" className={styles.directory} aria-label="Gestão da loja">
            <div className={styles.directoryHead}>
              <h2>Gestão</h2>
              <p>Administre sua operação</p>
            </div>
            <button type="button" className={styles.directoryStore} data-tone={storeState.tone} onClick={() => { haptic("step"); setStoreQuickOpen(true); }} aria-label={`Loja ${storeState.label}. ${storeState.detail}. Abrir controle rápido da loja`}>
              <i aria-hidden="true" />
              <span><strong>Loja {storeState.label.toLowerCase()}</strong><small>{storeState.detail}</small></span>
              <ChevronRight size={18} aria-hidden="true" className={styles.directoryArrow} />
            </button>
            {([
              ["Comercial", [
                ["catalogo", "Cardápio", BookOpen, null, "Produtos, categorias e adicionais"],
                ["campanhas", "Campanhas", Megaphone, null, "Banners e datas especiais"],
                ["cupons", "Cupons", Ticket, null, "Descontos e ofertas"],
                ["fidelidade", "Fidelidade", Gift, null, "Benefícios e relacionamento"],
              ]],
              ["Operação", [
                ["operacao", "Loja e horários", Store, null, "Agenda e funcionamento"],
                ["frete", "Entregas", Truck, null, "Taxas e regras de entrega"],
                ["mensageria", "Mensageria", MessageCircle, null, "Comunicação com clientes"],
                ["relatorios", "Relatórios", TrendingUp, null, "Vendas, pagamentos e produtos"],
                ["agendamentos", "Agendamentos", CalendarClock, null, "Pedidos futuros e horários"],
                ["cancelados", "Cancelados", XCircle, counts.cancelados, "Pedidos cancelados carregados"],
              ]],
              ["Recursos e suporte", [
                ["midia", "Central de mídia", Images, null, "Imagens e materiais"],
                ["gestao", "Saúde da operação", Activity, null, "Diagnóstico e integrações"],
                ["notificacoes", "Notificações", Bell, counts.attention, "Avisos de pedidos e da loja"],
                ["preferencias", "Preferências", Settings, null, "Densidade e aparência do painel"],
              ]],
            ] as Array<[string, Array<[string, string, typeof Bell, number | null, string]>]>).map(([group, items]) => (
              <div key={group} className={styles.directoryGroup} role="group" aria-label={group}>
                <h3>{group}</h3>
                <ul className={styles.directoryGrid}>
                  {items.map(([key, label, Icon, badge, hint]) => (
                    <li key={`${key}-${label}`}>
                      <button type="button" title={hint} onClick={() => {
                        haptic("step"); setAttentionOnly(false);
                        if (key === "notificacoes") { setNotificationCenterOpen(true); return; }
                        setTab(key as Tab);
                        window.requestAnimationFrame(() => document.getElementById("admin-management")?.scrollIntoView({behavior:"auto",block:"start"}));
                      }}>
                        <Icon size={20} aria-hidden="true" />
                        <span className={styles.directoryText}><strong>{label}</strong></span>
                        {badge != null && badge > 0 && <small>{badge}</small>}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : tab === "preferencias" ? (
          <section className={styles.management}>
            <div className={styles.prefsCard}>
              <h2>Densidade do painel</h2>
              <p>Compacto mostra mais itens por tela. Confortável deixa as listas mais espaçadas.</p>
              <div className={styles.prefsSegment} role="radiogroup" aria-label="Densidade do painel">
                {([["compact", "Compacto"], ["comfortable", "Confortável"]] as const).map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={density === value} data-active={density === value} onClick={() => { haptic("step"); setDensity(value); try { localStorage.setItem("dfl-admin-density-v1", value); } catch { /* opcional */ } }}>{label}</button>
                ))}
              </div>
              <small>Fica salvo só neste aparelho.</small>
            </div>
          </section>
        ) : tab === "catalogo" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>CATÁLOGO</span><h2>Cardápio da loja</h2></div><p>Edite o catálogo remoto sem alterar pedidos já realizados.</p></div><AdminSectionBoundary section="Cardápio" onBack={() => setTab("cozinha")}><CatalogAdmin /></AdminSectionBoundary></section>
        ) : tab === "operacao" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>FUNCIONAMENTO</span><h2>Loja agora & horários</h2></div><p>Abertura automática, forçada, modo de teste e agenda semanal.</p></div><AdminSectionBoundary section="Funcionamento" onBack={() => setTab("cozinha")}><StoreOperationAdmin /></AdminSectionBoundary><AdminSectionBoundary section="Impressão" onBack={() => setTab("cozinha")}><section className={styles.printTools} aria-label="Impressão"><div><Printer size={22} aria-hidden="true"/><div><h3>Impressão</h3><p>Teste sua impressora com um pedido fictício. Escolha 58 ou 80 mm na prévia.</p></div></div><DflButton variant="primary" onClick={imprimirPedidoExemplo}><Printer size={17} aria-hidden="true"/> Testar impressora</DflButton></section></AdminSectionBoundary></section>
        ) : tab === "agendamentos" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>AGENDAMENTOS</span><h2>Pedidos futuros</h2></div><p>Intervalo, antecedência, horários disponíveis e capacidade por faixa.</p></div><AdminSectionBoundary section="Agendamentos" onBack={() => setTab("cozinha")}><SchedulingAdmin /></AdminSectionBoundary></section>
        ) : tab === "frete" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>ENTREGA & FRETE</span><h2>Taxas e benefícios de entrega</h2></div><p>Taxa padrão, bairros e regras de frete grátis em um único lugar.</p></div><AdminSectionBoundary section="Entrega e frete" onBack={() => setTab("cozinha")}><DeliveryRatesAdmin /><FreeDeliveryAdmin /></AdminSectionBoundary></section>
        ) : tab === "cupons" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>CENTRAL DE PROMOÇÕES</span><h2>Campanhas & cupons</h2></div><p>Crie descontos, defina pedido mínimo e período, pause campanhas e escolha quais ofertas podem aparecer ao cliente.</p></div><AdminSectionBoundary section="Cupons e promoções" onBack={() => setTab("cozinha")}><CouponsAdmin /><PublicPromotionsAdmin /></AdminSectionBoundary></section>
        ) : tab === "campanhas" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>MARKETING & IDENTIDADE</span><h2>Campanhas visuais</h2></div><p>Banners, cores, etiquetas e temas de datas especiais, sem alterar preços ou pedidos.</p></div><AdminSectionBoundary section="Campanhas visuais" onBack={() => setTab("cozinha")}><VisualCampaignsAdmin /></AdminSectionBoundary><AdminSectionBoundary section="Links personalizados" onBack={() => setTab("cozinha")}><CommercialLinksAdmin /></AdminSectionBoundary></section>
         ) : tab === "midia" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>INFRAESTRUTURA</span><h2>Central de mídia</h2></div><p>Armazenamento, espelhos e revisão segura de imagens públicas.</p></div><AdminSectionBoundary section="Central de mídia" onBack={() => setTab("cozinha")}><MediaCenterAdmin /></AdminSectionBoundary></section>
        ) : tab === "fidelidade" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>FIDELIDADE</span><h2>Campanha de recompensas</h2></div><p>Configure benefícios reais. Apenas pedidos finalizados contam.</p></div><AdminSectionBoundary section="Fidelidade" onBack={() => setTab("cozinha")}><RewardsAdmin /></AdminSectionBoundary></section>
        ) : tab === "mensageria" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>COMUNICAÇÃO</span><h2>Central de mensageria</h2></div><p>Histórico recente, filas e diagnósticos sem envio automático.</p></div><AdminSectionBoundary section="Mensageria" onBack={() => setTab("cozinha")}><MessagingCenterAdmin /></AdminSectionBoundary></section>
        ) : tab === "gestao" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>SAÚDE DA OPERAÇÃO</span><h2>Saúde da loja</h2></div><p>Alertas da operação, abertura da loja, consumo de leituras e indicadores, sem atualização em tempo real.</p></div><AdminSectionBoundary section="Saúde e relatórios" onBack={() => setTab("cozinha")}>
            <AdminSectionBoundary
                section={"Saúde da operação"} onBack={() => setTab("cozinha")}>{ordersReady?<OperationHealthAdmin pedidos={pedidos} historyHasMore={historyHasMore} />:<p>Indicadores aguardando a confirmação dos pedidos.</p>}</AdminSectionBoundary>
            <AdminSectionBoundary
                section={"Experiência dos clientes"} onBack={() => setTab("cozinha")}><CustomerExperienceAdmin /></AdminSectionBoundary>
            <AdminSectionBoundary
                section={"Consumo do Firestore"} onBack={() => setTab("cozinha")}><FirestoreBudgetAdmin /></AdminSectionBoundary>
          </AdminSectionBoundary></section>
        ) : tab === "relatorios" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>DESEMPENHO</span><h2>Relatórios</h2></div><p>Vendas, pagamentos e produtos mais pedidos no período escolhido.</p></div>
            <AdminSectionBoundary
                section={"Relatórios"} onBack={() => setTab("cozinha")}>{ordersReady?<RelatoriosAdmin pedidos={pedidos} />:<p>Relatórios aguardando a confirmação dos pedidos.</p>}</AdminSectionBoundary>
          </section>
        ) : isOrderTab && !ordersReady ? (
          <section className={styles.management} role="status" aria-busy={loading}>{loading ? <AdminLoadingState label="Sincronizando pedidos da operação…" /> : <><h2>Pedidos ainda não confirmados</h2><p>{activeError ?? "Aguardando conexão com a loja."}</p><button type="button" onClick={retryActive}>Tentar novamente</button></>}</section>
        ) : isOrderTab ? (
          <>
            <div id="dfl-admin-order-queue" className={styles.queueHead}>
              <div>
                <span>{queueContext.eyebrow}</span>
                <h2>{queueContext.title}</h2>
                {queueContext.detail && <p>{queueContext.detail}</p>}
              </div>
              <b className={(tab === "concluidos" || tab === "cancelados") ? styles.historyCount : undefined}>{filtered.length}{(tab === "concluidos" || tab === "cancelados") ? <span>pedidos</span> : null}</b>
            </div>

            {tab === "agendados" && (overdueScheduledCount > 0 || scheduledOverdueOnly) && (
              <div className={styles.overdueScheduleBar} role="group" aria-label="Agendamentos no horário de preparo">
                <span>{overdueScheduledCount} {overdueScheduledCount === 1 ? "agendamento chegou ao horário" : "agendamentos chegaram ao horário"}</span>
                <button type="button" data-active={scheduledOverdueOnly} aria-pressed={scheduledOverdueOnly}
                  onClick={() => { haptic("step"); setAttentionOnly(false); setScheduledOverdueOnly((value) => !value); }}>
                  {scheduledOverdueOnly ? "Ver todos" : "Ver somente esses"}
                </button>
              </div>
            )}
            {(tab === "cozinha" || tab === "expedicao") && (tab === "cozinha" ? counts.cozinha : counts.expedicao) > 0 && (
              <div className={styles.stageFocusBar} role="group" aria-label="Filtrar pedidos por etapa">
                {([
                  ["all", "Todas", tab === "cozinha" ? counts.cozinha : counts.expedicao],
                  ...(tab === "cozinha" ? [
                    ["pendentes", "Novos", counts.pendentes],
                    ["producao", "Em preparo", counts.producao],
                  ] : [
                    ["prontos", "Prontos", counts.prontos],
                    ["rota", "Em rota", counts.rota],
                  ]),
                ] as Array<[StageFocus, string, number]>).map(([key, label, count]) => (
                  <button type="button" key={key} aria-pressed={visibleStageFocus === key}
                    data-active={visibleStageFocus === key}
                    onClick={() => { haptic("step"); setStageFocus(key); }}>
                    {label} <b>{count}</b>
                  </button>
                ))}
              </div>
            )}
            <div className={styles.queueTools}>
              <button
                type="button"
                className={styles.searchTrigger}
                data-active={searchOpen || Boolean(search)}
                onClick={() => {
                  if (searchOpen || search) {
                    setSearch("");
                    setSearchOpen(false);
                    return;
                  }
                  setSearchOpen(true);
                }}
                aria-expanded={searchOpen || Boolean(search)}
                aria-label={searchOpen || search ? "Fechar busca" : "Buscar pedido"}
                title="Buscar pedido"
              >
                <AdminIcon name="search" /><b>Buscar</b>
              </button>
              <div className={styles.filters}>
                <button data-active={serviceFilter === "todos"} onClick={() => setServiceFilter("todos")}>Todos</button>
                <button data-active={serviceFilter === "delivery"} onClick={() => setServiceFilter("delivery")}>Entrega</button>
                <button data-active={serviceFilter === "pickup"} onClick={() => setServiceFilter("pickup")}>Retirada</button>
                <button className={styles.attentionFilter} data-active={attentionOnly} onClick={() => setAttentionOnly((value) => !value)}>
                  {attentionOnly ? "Voltar" : "Atenção"} {counts.attention > 0 && <b>{counts.attention}</b>}
                </button>
              </div>
            </div>

            {(searchOpen || search) && (
              <label className={styles.search} data-open="true">
                <span>Buscar pedido</span>
                <input
                  autoFocus
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Cliente, telefone, pedido ou endereço"
                />
                <button type="button" onClick={() => { setSearch(""); setSearchOpen(false); }} aria-label="Fechar busca">×</button>
              </label>
            )}

            {(search.trim() || attentionOnly || serviceFilter !== "todos" || visibleStageFocus !== "all" || (tab === "agendados" && scheduledOverdueOnly)) && (
              <div className={styles.filterSummary} role="status">
                <span>{filtered.length} {filtered.length === 1 ? "pedido encontrado" : "pedidos encontrados"} com os filtros atuais</span>
                <button type="button" onClick={() => {
                  setSearch("");
                  setSearchOpen(false);
                  setAttentionOnly(false);
                  setServiceFilter("todos");
                  setStageFocus("all");
                  setScheduledOverdueOnly(false);
                }}>Limpar filtros</button>
              </div>
            )}

            <div className={styles.orderWorkspace} data-inspector-open={Boolean(selectedOrder)}>
              <div className={styles.grid} data-density={queueDensity}>
                {filtered.length
                  ? filtered.map((pedido) => (
                      <OrderCard
                        key={pedido.id}
                        pedido={pedido}
                        updateStatus={updateStatus}
                        imprimirPedido={imprimirPedido}
                        selected={selectedOrderId === pedido.id}
                        updating={updatingOrderId === pedido.id}
                        density={queueDensity}
                        onSelect={(requestedTab:OrderInspectorTab="resumo")=>{setInspectorSelection(prev=>({id:String(pedido.id),tab:requestedTab,request:prev.request+1}));setSelectedOrderId(pedido.id)}}
                      />
                    ))
                  : <div className={styles.empty} data-tab={tab}>
                      <span className={styles.emptyIcon}><AdminIcon name={tab === "agendados" ? "calendar" : tab === "expedicao" ? "dispatch" : tab === "concluidos" ? "history" : "orders"} /></span>
                      <strong>{search || attentionOnly || serviceFilter !== "todos" || visibleStageFocus !== "all" || (tab === "agendados" && scheduledOverdueOnly) ? "Nenhum resultado com estes filtros." : tab === "cozinha" ? "Cozinha zerada." : tab === "agendados" ? "Agenda sem pedidos." : tab === "expedicao" ? "Expedição limpa." : "Nenhum pedido carregado."}</strong>
                      <span>{search || attentionOnly || serviceFilter !== "todos" || visibleStageFocus !== "all" || (tab === "agendados" && scheduledOverdueOnly) ? "Limpe a busca ou ajuste os filtros para ampliar a fila." : tab === "cozinha" ? "Quando chegar um novo pedido ele aparece aqui imediatamente." : tab === "agendados" ? "Pedidos programados aparecem aqui ordenados por horário." : tab === "expedicao" ? "Pedidos prontos e em rota aparecem aqui." : "O histórico será exibido conforme os pedidos forem carregados."}</span>
                    </div>}
              </div>

              {selectedOrder && (
                <>
                  <button type="button" disabled={Boolean(updatingOrderId)} className={styles.sheetBackdrop} aria-label="Fechar detalhes" onClick={() => setSelectedOrderId(null)} />
                  <aside className={styles.orderInspector} role="dialog" aria-modal="true" aria-label="Detalhes do pedido">
                    <div className={styles.inspectorHead}>
                      <div><span>PEDIDO SELECIONADO</span><strong>#{String(selectedOrder.id).slice(-8).toUpperCase()} · Detalhes e ações</strong>{/* DFL-R70-ADMIN-ORDER-FOCUS */}</div>
                      <button type="button" disabled={Boolean(updatingOrderId)} onClick={() => setSelectedOrderId(null)} aria-label="Fechar detalhes" data-admin-inspector-close="true">×</button>
                    </div>
                    <OrderCard
                      key={String(selectedOrder.id)+":"+(inspectorSelection.id===String(selectedOrder.id)?inspectorSelection.request:0)}
                      initialTab={inspectorSelection.id===String(selectedOrder.id)?inspectorSelection.tab:"resumo"}
                      pedido={selectedOrder}
                      updateStatus={updateStatus}
                      imprimirPedido={imprimirPedido}
                      forceExpanded
                      inspector
                      updating={updatingOrderId === selectedOrder.id}
                    />
                  </aside>
                </>
              )}
            </div>

            {(tab === "concluidos" || tab === "cancelados") && (
              <div className={styles.loadMore} data-error={Boolean(historyError)}>
                {historyLoading ? (
                  <div className={styles.historyProgress}><span /><b>Carregando pedidos...</b></div>
                ) : historyError ? (
                  <>
                    <span className={styles.historyMessage}>{historyError}</span>
                    <button type="button" onClick={() => void refreshHistory()}>Tentar novamente</button>
                  </>
                ) : historyHasMore ? (
                  <button type="button" onClick={() => void loadMoreHistory()}>Carregar mais 20 pedidos</button>
                ) : (
                  <span className={styles.historyEnd}>Fim do histórico carregado.</span>
                )}
              </div>
            )}
          </>
        ) : null}
      </div>
      {(quickSwitcherOpen || quickEverOpened) && (
      <AdminQuickSwitcherWithSources
        open={quickSwitcherOpen}
        onClose={() => setQuickSwitcherOpen(false)}
        currentTab={tab as AdminQuickTarget}
        onNavigate={(target) => { setTab(target); setAttentionOnly(false); setSelectedOrderId(null); }}
        onAttention={() => { setTab("cozinha"); setAttentionOnly(true); setSearch(""); setServiceFilter("todos"); setSelectedOrderId(null); }}
        onNotifications={() => setNotificationCenterOpen(true)}
        onStore={() => setStoreQuickOpen(true)}
        counts={{cozinha:counts.cozinha,agendados:counts.agendados,expedicao:counts.expedicao,attention:counts.attention}}
        orders={ordersReady?operationalPedidos:[]}
        onOpenOrder={(id, orderTab) => { setTab(orderTab); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setStageFocus("all"); setScheduledOverdueOnly(false); setSelectedOrderId(id); }}
      />
      )}
      <AdminNotificationCenter
        open={notificationCenterOpen}
        onClose={() => setNotificationCenterOpen(false)}
        attentionCount={ordersReady?counts.attention:0}
        orders={ordersReady?operationalPedidos:[]}
        onOpenOrder={(id, orderTab) => { setTab(orderTab); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setStageFocus("all"); setScheduledOverdueOnly(false); setSelectedOrderId(id); }}
      />
      <AdminQuickStoreControl
        open={storeQuickOpen}
        settings={adminStoreSettings}
        confirmed={storeConfirmed}
        stateLabel={storeState.label}
        stateDetail={storeState.detail}
        onClose={() => setStoreQuickOpen(false)}
        onOpenFull={() => setTab("operacao")}
      />
    </main>
  );
}


export default function AdminPage() {
  return (
    <Suspense fallback={<AdminPanelLoading />}>
      <AdminPageContent />
    </Suspense>
  );
}
