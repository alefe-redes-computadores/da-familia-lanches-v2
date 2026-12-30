"use client";
import { within } from "@/lib/adminOrderRequest";
import { BrandMark } from "@/components/ui/BrandMark";
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { useDialogKeys } from "@/hooks/useDialogKeys";
import { takeAdminFocus } from "@/lib/adminFocus";
import { DflButton } from "@/components/ui/DflButton";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import { useDeferredValue, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { Activity, ArrowLeft, Bell, BookOpen, CalendarClock, CalendarDays, ChefHat, ChevronRight, ClipboardList, Gift, Settings, Settings2, History, Images, Megaphone, MessageCircle, Printer, Search, SlidersHorizontal, Store, Ticket, TrendingUp, Truck, XCircle, X } from "lucide-react";
import { useAuthStore } from "@/store/auth.store";
import { useAdminOrders } from "@/hooks/useAdminOrders";
import { OrderCard,type OrderInspectorTab } from "@/components/layout/OrderCard";
import { prepareOrderSummaryTransition } from "@/lib/rewards";
import { updateOrderStatus } from "@/lib/orderRepository";
import { evaluateStoreStatus } from "@/lib/storeSchedule";
import { useAdminStoreSettings } from "@/hooks/useAdminStoreSettings";
import { normalizarStatus } from "@/lib/orderUtils";
import { imprimirPedido, imprimirPedidoExemplo } from "@/lib/printOrder";
import { attentionOrderIds } from "@/lib/adminNoticeList";
import { adminOrderSearchText, compareOperationalOrders, ageLabel, orderAgeMinutes, isAwaitingCommercialAcceptance } from "@/lib/adminOrders";
import { orderMatchesStageFocus, stageFocusForTab, type StageFocus } from "@/lib/adminOrderStageFocus";
import { isOverdueScheduledOrder } from "@/lib/scheduledOrderFocus";
import { OrderPulse } from "@/components/admin/OrderPulse";
import { ScheduledReminderSettings } from "@/components/admin/ScheduledReminderSettings";
import styles from "./admin.module.css";
import { haptic } from "@/lib/haptics";
import { useHmlTestAdmin } from "@/hooks/useHmlTestAdmin";
import { AdminAuthGate } from "@/components/admin/AdminAuthGate";
import { BrandOpening } from "@/components/ui/BrandOpening";
import { OperationHealthAdmin } from "@/components/admin/OperationHealthAdmin";
import { PreferencesAdmin } from "@/components/admin/PreferencesAdmin";
import { ManagementDirectory } from "@/components/admin/ManagementDirectory";
import { StoreOperationAdmin } from "@/components/admin/StoreOperationAdmin";
import { StoreElsewhere, StoreProfileAdmin } from "@/components/admin/StoreProfileAdmin";
import { PaymentFactsAdmin } from "@/components/admin/PaymentFactsAdmin";
import { PixKeyAdmin } from "@/components/admin/PixKeyAdmin";
import { ShiftClosingCard } from "@/components/admin/ShiftClosingCard";
import { BaoGestorCard } from "@/components/admin/BaoGestorCard";
import { BaoContextNote } from "@/components/admin/BaoContextNote";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoPendingPix } from "@/lib/baoDomains";
import { orderCreatedTimestamp } from "@/lib/adminOrders";
import { isPixPaymentPending } from "@/lib/baoMoments";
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
const FirestoreBudgetAdmin = dynamic(() => import("@/components/admin/FirestoreBudgetAdmin").then((mod) => mod.FirestoreBudgetAdmin), { loading: AdminPanelLoading });
const CustomerExperienceAdmin = dynamic(() => import("@/components/admin/CustomerExperienceAdmin").then((mod) => mod.CustomerExperienceAdmin), { loading: AdminPanelLoading });
const OfficialChannelsAdmin = dynamic(() => import("@/components/admin/OfficialChannelsAdmin").then((mod) => mod.OfficialChannelsAdmin), { loading: AdminPanelLoading });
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

type Tab = "diretorio" | "preferencias" | "cozinha" | "agendados" | "expedicao" | "concluidos" | "cancelados" | "catalogo" | "operacao" | "agendamentos" | "frete" | "cupons" | "fidelidade" | "campanhas" | "midia" | "canais" | "mensageria" | "gestao" | "relatorios";
const MODULE_ICONS: Partial<Record<Tab, typeof Store>> = { operacao: Store, agendamentos: CalendarClock, frete: Truck, cupons: Ticket, campanhas: Megaphone, midia: Images, fidelidade: Gift, mensageria: MessageCircle, relatorios: TrendingUp, gestao: Activity, catalogo: BookOpen, preferencias: SlidersHorizontal };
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
  const testAdmin = useHmlTestAdmin(currentUser, Boolean(currentUser?.email && ADMINS.includes(currentUser.email)));
  const admins = useMemo(() => testAdmin ? [...ADMINS, testAdmin] : ADMINS, [testAdmin]);
  const {
    pedidos,
    loading,
    activeConfirmed,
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
    pararAlarme,
    reconhecerPedido,
    desfazerReconhecimentoPedido,
  } = useAdminOrders(currentUser, admins);
  const ordersReady = !loading && activeConfirmed;
  const [tab, setTab] = useState<Tab>("cozinha");
  // Veio do Bão Gestor: leva até o cadastro pedido (que carrega aos poucos) e oferece a volta.
  const [baoReturn, setBaoReturn] = useState(false);
  useEffect(() => {
    if (tab === "gestao") { setBaoReturn(false); return; }
    if (tab !== "operacao") return;
    const anchor = takeAdminFocus("anchor");
    if (!anchor) return;
    const timers = [200, 900, 1800].map((wait) => window.setTimeout(() => document.querySelector(`[data-admin-anchor="${anchor}"]`)?.scrollIntoView({ behavior: "auto", block: "start" }), wait));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [tab]);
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
  const authorized = Boolean(currentUser?.email && admins.includes(currentUser.email));
  // A sessão é a do navegador: sair ou entrar com outra conta em outra aba encerra a do Admin. A tela diz isso.
  const adminSeen = useRef<string | null>(null);
  if (authorized) adminSeen.current = currentUser?.email ?? null;
  const sessionNotice = !authLoading && !authorized && adminSeen.current
    ? (currentUser?.email
      ? `A conta ${currentUser.email} entrou neste navegador e substituiu a sessão do Admin (${adminSeen.current}). Entre de novo com a conta da loja.`
      : "A sessão do Admin foi encerrada neste navegador (saída nesta ou em outra aba, ou acesso vencido). Entre novamente.")
    : null;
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
    // Relatórios também precisam do histórico: sem ele, cancelados apareciam como 0.
    if (tab !== "concluidos" && tab !== "cancelados" && tab !== "relatorios") return;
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
    resolution?: Parameters<typeof updateOrderStatus>[0]["resolution"],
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
      message: status === "Aceito" ? "Registrando aceite; preparo ainda não iniciado…" : `Movendo o pedido para ${nextLabel}…`,
    });
    // R101: a acao aparece imediatamente na fila; nunca anunciar sucesso
    // antes do commit. A mensagem de espera nao faz consultas extras.
    const slowConfirmationTimer = window.setTimeout(() => {
      showFeedback({
        key: statusFeedbackKey,
        tone: "progress",
        title: "Confirmando na nuvem",
        message: "A etapa já aparece na fila. Aguardando gravação segura; não toque novamente.",
      });
    }, 1600);
    // Nenhum aviso de espera fica para sempre: sem resposta, a tela diz que não confirmou.
    const stuckTimer = window.setTimeout(() => {
      showFeedback({ key: statusFeedbackKey, tone: "error", title: "Sem confirmação ainda", message: "Não dá para afirmar que a etapa foi gravada. Confira o cartão antes de tocar de novo." });
      setOptimisticStatuses((current) => { const next = { ...current }; delete next[id]; return next; });
    }, 35000); // cobre o envio, uma repetição e a conferência no servidor
    haptic("step");

    try {
      const rewardPlan =
        pedido &&
        (
          nextLabel === "Finalizado" ||
          nextLabel === "Cancelado"
        )
          ? await within(prepareOrderSummaryTransition(
              pedido,
              nextLabel,
            ), 10000, "Não deu para conferir a fidelidade a tempo; nada foi enviado. Toque de novo.")
          : null;

      const result = await updateOrderStatus({
        orderId: id,
        nextStatus: status,
        pickup: pedido?.tipoEntrega === "pickup",
        rewardPlan,
        ...(cancellation ? { cancellation } : {}),
        ...(resolution ? { resolution } : {}),
      });

      showFeedback({
          key: statusFeedbackKey,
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
          key: statusFeedbackKey,
          tone: "info",
          title: "Fila sincronizada",
          message: current
            ? `Pedido já está em "${current}". A fila foi atualizada com o estado mais recente.`
            : "O pedido mudou de etapa em outro fluxo. A fila foi atualizada.",
        });
      } else if (message === "UNAUTHORIZED" && testAdmin) {
        showFeedback({
          key: statusFeedbackKey,
          tone: "info",
          title: "Conta de teste sem permissão",
          message: "O pedido foi preservado. Confira com o proprietário se esta conta continua liberada.",
        });
      } else {
        showFeedback({
          key: statusFeedbackKey,
          tone: "error",
          title: "Não foi possível atualizar",
          message: `O pedido foi preservado. ${adminErrorMessage(error, "Tente novamente em instantes.")}`,
        });
      }

      haptic("error");
      return false;
    } finally {
      window.clearTimeout(slowConfirmationTimer);
      window.clearTimeout(stuckTimer);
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
    attention: attentionOrderIds(operationalPedidos, now).size,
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
          ? ["Pendente", "Agendado", "Em Produção", "Pronto", "Saiu para Entrega"].includes(status)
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
        if (attentionOnly && !attentionOrderIds([pedido], now).size) return false;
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
        ["Pendente", "Agendado", "Em Produção", "Pronto", "Saiu para Entrega"].includes(
          normalizarStatus(pedido.status),
        ) && attentionOrderIds([pedido], now).size > 0)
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
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedOrder]);
  const inspectorRef = useRef<HTMLElement>(null);
  useDialogKeys(inspectorRef, () => { if (!updatingOrderId) setSelectedOrderId(null); }, Boolean(selectedOrder));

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
    return <div className={styles.statePage}><BrandOpening variant="command" label="Restaurando sua sessão segura…" continued /></div>;
  }
  if (!currentUser) {
    return <AdminAuthGate notice={sessionNotice} />;
  }

  if (testAdmin === undefined) return null; // conferindo a liberação da conta de teste (só na homologação)

  if (!authorized) {
    return (
      <AdminAuthGate
        deniedEmail={currentUser.email}
        notice={sessionNotice}
      />
    );
  }
  // DFL-R84-ADMIN-STARTUP: usa o estado existente, sem consultas ou temporizadores extras.
  // Shell and independent management tools remain available during order bootstrap.

  const tabItems: Array<[Tab, string, number | null]> = [
    ["cozinha", "Cozinha", counts.cozinha],
    ["agendados", "Agendados", counts.agendados],
    ["expedicao", "Expedição", counts.expedicao],
    ["concluidos", "Concluídos", historyReady ? counts.concluidos : null],
    ["cancelados", "Cancelados", historyReady ? counts.cancelados : null],
    ["catalogo", "Cardápio", null],
    ["operacao", "Funcionamento", null],
    ["agendamentos", "Agendamentos", null],
    ["frete", "Entrega & frete", null],
    ["cupons", "Cupons", null],
    ["campanhas", "Campanhas visuais", null],
    ["midia", "Central de mídia", null],
    ["fidelidade", "Fidelidade", null],
    ["mensageria", "Mensageria", null],
    ["canais", "Canais oficiais", null],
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

  const storeState = !storeConfirmed?{label:"A confirmar",tone:"maintenance",detail:"Aguardando confirmação do funcionamento na nuvem."}:storeStatus.mode === "test_open"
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
  const managementActive = ["diretorio","preferencias","cancelados","catalogo","operacao","agendamentos","frete","cupons","campanhas","midia","fidelidade","mensageria","canais","gestao","relatorios"].includes(tab);
  const activeOrders = counts.cozinha + counts.agendados + counts.expedicao;

  const queueContext = (() => {
    if (attentionOnly) {
      return {
        title: "Pedidos que pedem ação",
        detail: counts.attention > 0
          ? `${counts.attention} ${counts.attention === 1 ? "pedido precisa" : "pedidos precisam"} de atenção agora.`
          : "Nenhum pedido precisa de atenção agora.",
      };
    }

    // Cozinha e expedição: as contagens já estão no topo da fila; sem linha repetida.
    if (tab === "cozinha") return { title: "Cozinha", detail: "" };
    if (tab === "expedicao") return { title: "Expedição", detail: "" };

    if (tab === "agendados") {
      return {
        title: "Agendados",
        detail: counts.agendados > 0
          ? `${counts.agendados} ${counts.agendados === 1 ? "pedido programado" : "pedidos programados"}`
          : "Nenhum pedido futuro aguardando produção.",
      };
    }

    if (tab === "concluidos") {
      return {
        title: "Concluídos",
        detail: "Pedidos finalizados carregados no histórico.",
      };
    }

    return {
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
  // Cabecalho do celular: so dia e mes ("18/12") para o horario caber inteiro em 360 px.
  const mobileDate = (() => {
    return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" }).format(currentMoment);
  })();
  const desktopTime = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(currentMoment);
  const adminInitial = String(currentUser.email || "A").trim().charAt(0).toUpperCase() || "A";

  const openBaoCentral = () => { setTab("gestao"); window.setTimeout(() => document.getElementById("bao-gestor")?.scrollIntoView({ behavior: "auto", block: "start" }), 120); };

  return (
    <main className={styles.page}>
      <aside className={styles.desktopRail} aria-label="Navegação administrativa">
        <div className={styles.railBrand}>
          <div className={styles.railMark} aria-hidden="true"><BrandMark variant="command" /></div>
          <div>
            <strong>DFL COMMAND</strong>
            <span>Da Família Lanches</span>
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
          <button className={styles.alarm} data-order-alarm onClick={pararAlarme}>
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
            <div className={styles.mobileBrandMark} aria-hidden="true"><BrandMark variant="command" /></div>
            <span><strong>DFL COMMAND</strong><small>{mobileDate} · {desktopTime}</small></span>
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
            <span><b>{storeState.label}</b><small>{!storeConfirmed?"loja":storeStatus.mode === "test_open" ? "teste" : storeStatus.source === "manual" ? "manual" : "agenda"}</small></span>
          </button>
          </div>
        </header>

        {/* O painel de gestao deve abrir diretamente nas ferramentas, sem repetir cards da cozinha. */}
        {isOrderTab && ordersReady && <>
        <OrderPulse
          counts={{ pendentes: counts.pendentes, producao: counts.producao, prontos: counts.prontos, rota: counts.rota, attention: counts.attention }}
          active={(tab === "cozinha" || tab === "expedicao") ? visibleStageFocus : "all"}
          priority={priorityOrder ? { name: String(priorityOrder.userName || priorityOrder.nomeCliente || priorityOrder.customerName || "Pedido"), age: ageLabel(priorityOrder) } : null}
          calm={storeState.detail}
          onPriority={() => {
            if (!priorityOrder) return;
            setAttentionOnly(true);
            setSelectedOrderId(String(priorityOrder.id));
          }}
          onStage={(target, focus) => { haptic("step"); setTab(target); setAttentionOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setScheduledOverdueOnly(false); setStageFocus(focus); setSelectedOrderId(null); }}
        />

        {/* R21: painel montado em todas as abas para nao perder os avisos internos. */}
        <ScheduledReminderSettings alwaysShow={tab === "agendados"} orders={operationalPedidos} onOpenSchedules={() => {
          setTab("agendados"); setAttentionOnly(false); setScheduledOverdueOnly(false); setSearch(""); setSearchOpen(false); setServiceFilter("todos"); setStageFocus("all"); setSelectedOrderId(null);
        }} />
        {tab === "cozinha" && (() => { const waiting = operationalPedidos.filter((p) => isPixPaymentPending(p) && now - (orderCreatedTimestamp(p) || now) > 30 * 60_000).sort((a, b) => (orderCreatedTimestamp(a) || 0) - (orderCreatedTimestamp(b) || 0)); const finding = baoPendingPix({ waiting: waiting.length }); return finding && <BaoNote headline={finding.title} action={{ label: finding.action!, onClick: () => setSelectedOrderId(String(waiting[0].id)) }}><p>{finding.text}</p></BaoNote>; })()}
        {overdueScheduledCount > 0 && (
          <section className={styles.scheduledPriorityBanner} role="status" aria-label="Agendamentos que chegaram ao horário">
            <div><strong>{overdueScheduledCount} {overdueScheduledCount === 1 ? "agendamento precisa de conferência" : "agendamentos precisam de conferência"}</strong><span>O horário previsto chegou. Confira a fila para iniciar o preparo quando apropriado.</span></div>
            <button type="button" onClick={() => { setTab("agendados"); setScheduledOverdueOnly(true); setAttentionOnly(false); setServiceFilter("todos"); setStageFocus("all"); setSearch(""); setSearchOpen(false); setSelectedOrderId(null); }}>
              Ver agendamentos
            </button>
          </section>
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
              <b>{!ordersReady||!historyReady?"—":counts.concluidos}{historyReady&&historyHasMore?"+":""}</b>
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

          {isOrderTab && (
            <label className={styles.desktopSearch}>
              <AdminIcon name="search" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar pedido, cliente..."
              />
              {search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca"><X size={18} aria-hidden="true"/></button>}
            </label>
          )}
        </section>

        {managementActive && tab !== "diretorio" && (
          <section id="admin-management" className={styles.r64ManagementSwitch} aria-label="Gestão da loja">
            <button type="button" className={styles.directoryBack} aria-label="Voltar para Gestão" onClick={() => { haptic("step"); setTab("diretorio"); setAttentionOnly(false); }}>
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
            <strong className={styles.r64ManagementTitle}>{tab === "operacao" ? "Loja e horários" : tab === "frete" ? "Entrega e taxas" : tab === "catalogo" ? "Cardápio" : tab === "campanhas" ? "Campanhas visuais" : tab === "mensageria" ? "Mensageria" : tab === "canais" ? "Canais oficiais" : tab === "preferencias" ? "Preferências" : tab === "gestao" ? "Saúde da operação" : tab === "relatorios" ? "Relatórios" : tabItems.find(([key]) => key === tab)?.[1] || "Ferramentas"}</strong>
            <span className={styles.moduleIcon} aria-hidden="true">{(() => { const Icon = MODULE_ICONS[tab] ?? Settings2; return <Icon size={22} />; })()}</span>
          </section>
        )}

        {baoReturn && tab !== "gestao" && <button type="button" className={styles.baoReturn} onClick={() => { haptic("step"); openBaoCentral(); }}><ArrowLeft size={18} aria-hidden="true" />Voltar ao Bão Gestor</button>}

        {tab === "diretorio" ? (
          <ManagementDirectory
            storeState={storeState}
            canceledCount={historyReady ? counts.cancelados : null}
            attentionCount={counts.attention}
            onStore={() => setStoreQuickOpen(true)}
            onSelect={(key) => {
              setAttentionOnly(false);
              if (key === "homologacao") { window.location.assign("/hml"); return; }
              if (key === "notificacoes") { setNotificationCenterOpen(true); return; }
              // O Bão Gestor abre no topo da tela de saúde, onde ele mora.
              setTab(key === "bao" ? "gestao" : key as Tab);
              window.requestAnimationFrame(() => document.getElementById(key === "bao" ? "bao-gestor" : "admin-management")?.scrollIntoView({behavior:"auto",block:"start"}));
            }}
          />
        ) : tab === "preferencias" ? (
          <section className={styles.management}>
            <PreferencesAdmin density={density} onOpenNotifications={() => setNotificationCenterOpen(true)} onDensity={(value) => { setDensity(value); try { localStorage.setItem("dfl-admin-density-v1", value); } catch { /* opcional */ } }} />
          </section>
        ) : tab === "catalogo" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Catálogo</span><h2>Cardápio da loja</h2></div><p>Edite o catálogo remoto sem alterar pedidos já realizados.</p></div><AdminSectionBoundary section="Bão no cardápio" onBack={() => setTab("cozinha")}><BaoContextNote categories={["cardapio", "demanda"]} onOpen={openBaoCentral} /></AdminSectionBoundary><AdminSectionBoundary section="Cardápio" onBack={() => setTab("cozinha")}><CatalogAdmin /></AdminSectionBoundary></section>
        ) : tab === "operacao" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Funcionamento</span><h2>Loja agora & horários</h2></div><p>Abertura automática, forçada, modo de teste e agenda semanal.</p></div><AdminSectionBoundary section="Bão na loja" onBack={() => setTab("cozinha")}><BaoContextNote categories={["pagamentos", "loja"]} onOpen={openBaoCentral} /></AdminSectionBoundary><div data-admin-anchor="funcionamento"><AdminSectionBoundary section="Funcionamento" onBack={() => setTab("cozinha")}><StoreOperationAdmin /></AdminSectionBoundary></div><div data-admin-anchor="cadastro"><AdminSectionBoundary section="Cadastro da loja" onBack={() => setTab("cozinha")}><StoreProfileAdmin /></AdminSectionBoundary></div><div data-admin-anchor="pagamentos"><AdminSectionBoundary section="Formas de pagamento" onBack={() => setTab("cozinha")}><PaymentFactsAdmin /></AdminSectionBoundary></div><AdminSectionBoundary section="Chave Pix" onBack={() => setTab("cozinha")}><PixKeyAdmin /></AdminSectionBoundary><AdminSectionBoundary section="O resto da loja" onBack={() => setTab("cozinha")}><StoreElsewhere onOpen={(area) => { setTab(area); window.scrollTo({ top: 0 }); }} /></AdminSectionBoundary><AdminSectionBoundary section="Impressão" onBack={() => setTab("cozinha")}><section className={styles.printTools} aria-label="Impressão"><div><Printer size={22} aria-hidden="true"/><div><h3>Impressão</h3><p>Teste sua impressora com um pedido fictício. Escolha 58 ou 80 mm na prévia.</p></div></div><DflButton variant="secondary" onClick={imprimirPedidoExemplo}><Printer size={17} aria-hidden="true"/> Testar impressora</DflButton></section></AdminSectionBoundary></section>
        ) : tab === "agendamentos" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Agendamentos</span><h2>Pedidos futuros</h2></div><p>Intervalo, antecedência, horários disponíveis e capacidade por faixa.</p></div><AdminSectionBoundary section="Agendamentos" onBack={() => setTab("cozinha")}><SchedulingAdmin /></AdminSectionBoundary></section>
        ) : tab === "frete" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Entrega & frete</span><h2>Taxas e benefícios de entrega</h2></div><p>Taxa padrão, bairros e regras de frete grátis em um único lugar.</p></div><AdminSectionBoundary section="Entrega e frete" onBack={() => setTab("cozinha")}><DeliveryRatesAdmin /><FreeDeliveryAdmin /></AdminSectionBoundary></section>
        ) : tab === "cupons" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Central de promoções</span><h2>Campanhas & cupons</h2></div><p>Crie descontos, defina pedido mínimo e período, pause campanhas e escolha quais ofertas podem aparecer ao cliente.</p></div><AdminSectionBoundary section="Cupons e promoções" onBack={() => setTab("cozinha")}><CouponsAdmin pedidos={ordersReady ? pedidos : null} /></AdminSectionBoundary></section>
        ) : tab === "campanhas" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Marketing & identidade</span><h2>Campanhas visuais</h2></div><p>Banners, cores, etiquetas e temas de datas especiais, sem alterar preços ou pedidos.</p></div><AdminSectionBoundary section="Campanhas visuais" onBack={() => setTab("cozinha")}><VisualCampaignsAdmin /></AdminSectionBoundary><AdminSectionBoundary section="Links personalizados" onBack={() => setTab("cozinha")}><CommercialLinksAdmin /></AdminSectionBoundary></section>
         ) : tab === "midia" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Infraestrutura</span><h2>Central de mídia</h2></div><p>Armazenamento, espelhos e revisão segura de imagens públicas.</p></div><AdminSectionBoundary section="Central de mídia" onBack={() => setTab("cozinha")}><MediaCenterAdmin /></AdminSectionBoundary></section>
        ) : tab === "fidelidade" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Fidelidade</span><h2>Campanha de recompensas</h2></div><p>Configure benefícios reais. Apenas pedidos finalizados contam.</p></div><AdminSectionBoundary section="Fidelidade" onBack={() => setTab("cozinha")}><RewardsAdmin pedidos={ordersReady ? pedidos : null} /></AdminSectionBoundary></section>
        ) : tab === "canais" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Comunicação</span><h2>Canais oficiais</h2></div><p>Os endereços que o cliente vê no site, nas mensagens e no Bão.</p></div><AdminSectionBoundary section="Canais oficiais" onBack={() => setTab("cozinha")}><OfficialChannelsAdmin /></AdminSectionBoundary></section>
        ) : tab === "mensageria" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Comunicação</span><h2>Central de mensageria</h2></div><p>Histórico recente, filas e diagnósticos sem envio automático.</p></div><AdminSectionBoundary section="Mensageria" onBack={() => setTab("cozinha")}><MessagingCenterAdmin /></AdminSectionBoundary></section>
        ) : tab === "gestao" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><h2>Saúde da operação</h2></div></div><AdminSectionBoundary section="Saúde e relatórios" onBack={() => setTab("cozinha")}>
            <AdminSectionBoundary section="Fechamento do turno" onBack={() => setTab("cozinha")}><ShiftClosingCard pedidos={operationalPedidos} ready={ordersReady} stale={Boolean(activeError)} onRetry={retryActive} storeMode={storeConfirmed?storeStatus.mode:undefined} onGo={(next) => { setAttentionOnly(false); setTab(next); }} /></AdminSectionBoundary>
            <div id="bao-gestor" /><AdminSectionBoundary section="Bão Gestor" onBack={() => setTab("cozinha")}><BaoGestorCard pedidos={operationalPedidos} ready={ordersReady} historyHasMore={historyHasMore} onGo={(target) => { setTab(target); setAttentionOnly(false); setBaoReturn(true); }} /></AdminSectionBoundary>
            <AdminSectionBoundary
                section={"Saúde da operação"} onBack={() => setTab("cozinha")}>{ordersReady?<OperationHealthAdmin pedidos={operationalPedidos} historyHasMore={historyHasMore} now={now} />:<p>Indicadores aguardando a confirmação dos pedidos.</p>}</AdminSectionBoundary>
            <AdminSectionBoundary
                section={"Experiência dos clientes"} onBack={() => setTab("cozinha")}><CustomerExperienceAdmin /></AdminSectionBoundary>
            <details className={styles.supportOnly}><summary>Diagnóstico para suporte</summary><AdminSectionBoundary
                section={"Uso do banco de dados"} onBack={() => setTab("cozinha")}><FirestoreBudgetAdmin /></AdminSectionBoundary></details>
          </AdminSectionBoundary></section>
        ) : tab === "relatorios" ? (
          <section className={styles.management}><div className={styles.sectionHeading}><div><span>Desempenho</span><h2>Relatórios</h2></div><p>Vendas, pagamentos e produtos mais pedidos no período escolhido.</p></div>
            <AdminSectionBoundary
                section={"Relatórios"} onBack={() => setTab("cozinha")}>{ordersReady?<RelatoriosAdmin pedidos={pedidos} historyReady={historyReady} historyHasMore={historyHasMore} />:<p>Relatórios aguardando a confirmação dos pedidos.</p>}</AdminSectionBoundary>
          </section>
        ) : isOrderTab && !ordersReady ? (
          <section className={styles.management} role="status" aria-busy={loading}>{loading ? <AdminLoadingState label="Sincronizando pedidos da operação…" /> : <><h2>Pedidos ainda não confirmados</h2><p>{activeError ?? "Aguardando conexão com a loja."}</p><button type="button" onClick={retryActive}>Tentar novamente</button></>}</section>
        ) : isOrderTab ? (
          <>
            <div id="dfl-admin-order-queue" className={styles.queueHead}>
              <div>
                {tab !== "cancelados" && <h2>{queueContext.title}</h2>}
                {queueContext.detail && <p>{queueContext.detail}</p>}
              </div>
              <b className={(tab === "concluidos" || tab === "cancelados") ? styles.historyCount : undefined}>{filtered.length}{(tab === "concluidos" || tab === "cancelados") ? <>{historyHasMore ? "+" : ""}<span>{historyHasMore ? "pedidos carregados" : filtered.length === 1 ? "pedido" : "pedidos"}</span></> : null}</b>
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
                <button type="button" onClick={() => { setSearch(""); setSearchOpen(false); }} aria-label="Fechar busca"><X size={18} aria-hidden="true"/></button>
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
                      <strong>{search || attentionOnly || serviceFilter !== "todos" || visibleStageFocus !== "all" || (tab === "agendados" && scheduledOverdueOnly) ? "Nenhum resultado com estes filtros." : tab === "cozinha" ? "Cozinha zerada." : tab === "agendados" ? "Agenda sem pedidos." : tab === "expedicao" ? "Expedição limpa." : historyError ? "Histórico não carregado." : "Nenhum pedido carregado."}</strong>
                      <span>{search || attentionOnly || serviceFilter !== "todos" || visibleStageFocus !== "all" || (tab === "agendados" && scheduledOverdueOnly) ? "Limpe a busca ou ajuste os filtros para ampliar a fila." : (tab === "concluidos" || tab === "cancelados") ? "Aqui entram só os pedidos já carregados. A soma do período fica em Relatórios." : tab === "cozinha" ? "Quando chegar um novo pedido ele aparece aqui imediatamente." : tab === "agendados" ? "Pedidos programados aparecem aqui ordenados por horário." : tab === "expedicao" ? "Pedidos prontos e em rota aparecem aqui." : "O histórico será exibido conforme os pedidos forem carregados."}</span>
                    </div>}
              </div>

              {selectedOrder && (
                <>
                  <button type="button" disabled={Boolean(updatingOrderId)} className={styles.sheetBackdrop} aria-label="Fechar detalhes" onClick={() => setSelectedOrderId(null)} />
                  <aside ref={inspectorRef} className={styles.orderInspector} role="dialog" aria-modal="true" aria-label="Detalhes do pedido">
                    <div className={styles.inspectorHead}>
                      <div><strong>Detalhes do pedido</strong>{/* DFL-R70-ADMIN-ORDER-FOCUS */}</div>
                      <button type="button" disabled={Boolean(updatingOrderId)} onClick={() => setSelectedOrderId(null)} aria-label="Fechar detalhes" data-admin-inspector-close="true"><X size={18} aria-hidden="true"/></button>
                    </div>
                    <OrderCard
                      key={String(selectedOrder.id)+":"+(inspectorSelection.id===String(selectedOrder.id)?inspectorSelection.request:0)}
                      initialTab={inspectorSelection.id===String(selectedOrder.id)?inspectorSelection.tab:"resumo"}
                      pedido={selectedOrder}
                      updateStatus={updateStatus}
                      imprimirPedido={imprimirPedido}
                      forceExpanded
                      inspector
                      history={pedidos}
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
        onHml={() => window.location.assign("/hml")}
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
    <Suspense fallback={<div className={styles.statePage}><BrandOpening variant="command" label="Restaurando sua sessão segura…" immediate /></div>}>
      <AdminPageContent />
    </Suspense>
  );
}
