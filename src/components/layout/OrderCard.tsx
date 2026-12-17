"use client";
import { groupAddonUnits } from "@/lib/addonQuantity";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useRef, useState } from "react";
import { UserRound, MapPin, CreditCard, ShoppingBag, ReceiptText, MessageCircle, Printer, Info, PackageCheck, Copy, Check, Clock3, Route, MessageSquareText, ExternalLink, X, TriangleAlert, Store, PackageX, Bike, Gauge, Wrench, PhoneOff, UserRoundX, PauseCircle, AlertTriangle } from "lucide-react";
import { haptic } from "@/lib/haptics";
import { getOrderItems, paymentLabel } from "@/lib/orderCompat";
import { normalizarStatus, getColorByStatus, formatarData } from "@/lib/orderUtils";
import { canTransitionOrderStatus, statusTitle } from "@/lib/orderStatus";
import { ageLabel, operationalAttention, scheduledOrderUrgency } from "@/lib/adminOrders";
import { openDflEntregas } from "@/lib/adminDeliveryBridge";
import { ORDER_CANCELLATION_REASONS, type OrderCancellationReasonCode } from "@/lib/orderCancellation";
import styles from "./OrderCard.module.css";
import { SiteMessagingRecovery } from "./SiteMessagingRecovery";
import { phoneCanonicalE164BR } from "@/lib/phoneBR";
import { adminDeliveryPosition } from "@/lib/adminDeliveryPosition";
import { adminOrderAddress } from "@/lib/adminOrderAddress";
import { inspectDistrict } from "@/lib/addressIntelligence";
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { AdminPixConfirmation } from "./AdminPixConfirmation";

export type OrderInspectorTab="resumo"|"itens"|"cliente"|"entrega"|"pagamento";
const adminBRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function OrderCard({ pedido, updateStatus, imprimirPedido, selected = false, onSelect, forceExpanded = false, inspector = false, updating = false, density = "comfortable", initialTab="resumo" }: any) {
  const [expanded, setExpanded] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<OrderInspectorTab>(initialTab);
  useEffect(()=>{setInspectorTab(initialTab)},[pedido.id,initialTab]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [copyFailed,setCopyFailed]=useState(false);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const cancelCloseRef = useRef<HTMLButtonElement>(null);
  const cancelDialogRef=useRef<HTMLElement>(null);
  const cancelLock=useRef(false);
  useEffect(()=>{
    if(!cancelConfirm)return;
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    cancelCloseRef.current?.focus();
    return()=>{if(previous?.isConnected)previous.focus()};
  },[cancelConfirm]);
  const [cancelReasonCode, setCancelReasonCode] = useState<OrderCancellationReasonCode | null>(null);
  const [cancelNote, setCancelNote] = useState("");
  const [cancelPublicNote, setCancelPublicNote] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [pauseSuggestions, setPauseSuggestions] = useState<Array<{id:string;name:string}>>([]);
  const [pauseSelected, setPauseSelected] = useState<string[]>([]);
  const isExpanded = forceExpanded || expanded;
  const statusAtual = normalizarStatus(pedido.status);
  const accepted = (statusAtual === "Pendente" || statusAtual === "Agendado") &&
    typeof pedido.acceptedAt === "string" && Number.isFinite(Date.parse(pedido.acceptedAt));
  const terminal = statusAtual === "Finalizado" || statusAtual === "Cancelado";
  const terminalTone = statusAtual === "Finalizado" ? "success" : statusAtual === "Cancelado" ? "danger" : "active";
  const itens = getOrderItems(pedido);
  const customer = pedido.customerSnapshot && typeof pedido.customerSnapshot === "object" ? pedido.customerSnapshot : {};
  const customerName = String(pedido.userName || customer.name || pedido.nomeCliente || pedido.customerName || pedido.nome || "Cliente").trim();
  const telefone = String(pedido.userPhone || pedido.phone || customer.phone || customer.phoneE164 || "").trim();
  const pickup = pedido.tipoEntrega === "pickup";
  const total = Number(pedido.total || 0);
  const formatBRL = (amount: number) => adminBRL.format(Number.isFinite(amount) ? amount : 0);
  const troco = Number(String(pedido.trocoPara ?? pedido.troco ?? "").replace(",", "."));
  const attention = operationalAttention(pedido);
  const scheduledUrgency = scheduledOrderUrgency(pedido);
  const logisticsCompleted =
    !pickup &&
    (pedido.deliveryTrackingEvent === "delivery.completed" ||
      Boolean(pedido.deliveryTrackingCompletedAt));
  const commercialCompletionPending =
    logisticsCompleted &&
    statusAtual !== "Finalizado" &&
    statusAtual !== "Cancelado";
  const scheduledAt = typeof pedido.scheduledFor === "string" ? Date.parse(pedido.scheduledFor) : Number.NaN;
  const scheduledLabel = Number.isFinite(scheduledAt)
    ? new Intl.DateTimeFormat("pt-BR", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
      }).format(new Date(scheduledAt)).replace(".", "")
    : String(pedido.scheduledLabel || "").trim();
  const hasLogisticsLink = Boolean(pedido.deliveryId);
  const fulfillmentLabel = pickup ? "RETIRADA" : "ENTREGA";
  const itemCount = itens.reduce((sum, item) => sum + item.quantity, 0);
  const queuePreviewItems = itens.slice(0, density === "rush" ? 1 : itens.length <= 3 ? 3 : 2);
  const generalNote = typeof pedido.observacao === "string" ? pedido.observacao.trim() : "";
  const notedItems = itens.filter(item => String(item.observation || "").trim());
  const itemNoteLabel = notedItems.length === 1 ? "1 item com observação" : `${notedItems.length} itens com observação`;
  const paymentState = statusAtual === "Cancelado" ? "Pedido cancelado" : pixPaid(pedido) ? "Pagamento confirmado" : "Recebimento não confirmado";
  // R36: deliveryStopsAhead e deliveryIsNextStop são dados brutos; não
  // exibir posição ou próxima parada sem início e contagem confiável.
  const logisticsPosition = adminDeliveryPosition(pedido);
  const logisticsSummary = logisticsPosition.label;
  const stageTone =
    statusAtual === "Pendente" || statusAtual === "Agendado" ? "new" :
    statusAtual === "Em Produção" ? "production" :
    statusAtual === "Pronto" ? "ready" :
    statusAtual === "Saiu para Entrega" ? "route" :
    statusAtual === "Finalizado" ? "completed" : "canceled";
  const stages = pickup
    ? ["Pendente", "Em Produção", "Pronto", "Finalizado"]
    : ["Pendente", "Em Produção", "Pronto", "Saiu para Entrega", "Finalizado"];
  const currentStageIndex = Math.max(0, stages.indexOf(statusAtual));
  const rawOrigin = String(
    pedido.origem ||
    pedido.origin ||
    pedido.source ||
    pedido.canal ||
    pedido.channel ||
    ""
  ).trim();
  const originLabel = rawOrigin || "Origem não informada";
  const customerMode = String(pedido.customerMode || "").toLowerCase();
  const checkoutChannel = String(pedido.checkoutChannel || "").toLowerCase();
  const handoffChannel = String(pedido.handoffChannel || "").toLowerCase();
  const orderBadges = [
    { key: "origin", label: checkoutChannel === "site" || pedido.sourceSystem === "dfl_site" ? "SITE" : originLabel.toUpperCase(), tone: "site" },
    { key: "customer", label: customerMode === "google" ? "GOOGLE" : customerMode === "guest" ? "CONVIDADO" : "", tone: customerMode === "google" ? "google" : "guest" },
    { key: "handoff", label: handoffChannel === "whatsapp" ? "CANAL WHATSAPP" : "", tone: "whatsapp" },
    { key: "recovered", label: pedido.recoveredCheckout === true ? "RECUPERADO" : "", tone: "recovered" },
  ].filter((badge) => badge.label);

  const rawMessageStatus = String(
    pedido.messagingStatus ||
    pedido.orderMessagingStatus ||
    pedido.whatsappStatus ||
    pedido.messageStatus ||
    ""
  ).trim();
  const messageStatusLabel = rawMessageStatus || "Sem status de mensagem no pedido";

  const shortOrderId = String(pedido.id || "").slice(-8).toUpperCase();
  const normalizedAddress = adminOrderAddress(pedido);
  const addressLabel = pickup ? "Retirada no local" : normalizedAddress.full;
  const addressSummary = pickup ? "Retirada no local" : normalizedAddress.summary;

  const copyValue = async (key: string, value: string) => {
    const text = String(value || "").trim();
    if (!text) return;
    setCopyFailed(false);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.focus();
        area.select();
        try{if(!document.execCommand("copy"))throw Error("COPY_UNAVAILABLE")}finally{area.remove()}
      }
      setCopiedKey(key);
      haptic("success");
      window.setTimeout(() => setCopiedKey((current) => current === key ? null : current), 1400);
    } catch (error) {
      console.error("[admin/order-copy]", error);
      setCopyFailed(true);haptic("error");
    }
  };

  const timeline = stages.map((stage, index) => ({
    stage,
    state: index < currentStageIndex ? "done" : index === currentStageIndex ? "current" : "pending",
  }));


  const handleOpenDflEntregas = () => {
    openDflEntregas(
      pedido.deliveryId,
      pedido.id,
    );
  };

  const openWhatsApp = () => {
    let d = telefone.replace(/\D/g, "");
    if (!d) return;
    if (!d.startsWith("55")) d = `55${d}`;
    window.open(`https://api.whatsapp.com/send?phone=${d}`, "_blank", "noopener,noreferrer");
  };

  const next =
    statusAtual === "Pendente" || statusAtual === "Agendado" ? (accepted ? ["Em Produção", "Iniciar preparo", "warm"] : ["Aceito", "Aceitar pedido", "warm"]) :
    statusAtual === "Em Produção" ? ["Pronto", "Marcar pronto", "green"] :
    statusAtual === "Pronto" && !pickup ? ["Saiu para Entrega", "Despachar", "blue"] :
    (statusAtual === "Saiu para Entrega" || (statusAtual === "Pronto" && pickup)) ? ["Finalizado", pickup?"Concluir retirada":"Concluir entrega", "green"] :
    null;

  const canCancel = !["Finalizado", "Cancelado"].includes(statusAtual)
    && canTransitionOrderStatus(statusAtual, "Cancelado", pickup);

  const confirmCancellation = async () => {
    if (!cancelReasonCode || cancelBusy || cancelLock.current || updating) return;
    const reason = ORDER_CANCELLATION_REASONS.find((item) => item.code === cancelReasonCode);
    if (!reason) return;

    cancelLock.current=true;setCancelBusy(true);
    try {
      const confirmed = await updateStatus(pedido.id, "Cancelado", pedido, {
        reasonCode: reason.code,
        reasonLabel: reason.label,
        note: cancelNote.trim() || undefined,
        publicNote: cancelPublicNote.trim() || undefined,
        itemProductIds: cancelReasonCode === "item_unavailable"
          ? itens.map((item: any) => String(item.id || "")).filter(Boolean)
          : [],
      });
      // R101: nao fechar a confirmacao de cancelamento se o servidor recusou.
      if (confirmed !== true) return;
      if (cancelReasonCode === "item_unavailable") {
        const candidates: Array<{id:string;name:string}> = itens
          .map((item: any) => ({ id: String(item.id || "").trim(), name: String(item.name || "Produto").trim() }))
          .filter((item: {id:string;name:string}) => Boolean(item.id))
          .filter((item: {id:string;name:string}, index: number, all: Array<{id:string;name:string}>) => all.findIndex(other => other.id === item.id) === index);
        setPauseSuggestions(candidates);
        setPauseSelected([]);
      } else {
        setPauseSuggestions([]);
        setPauseSelected([]);
      }
      setCancelConfirm(false);
      setCancelReasonCode(null);
      setCancelNote("");
      setCancelPublicNote("");
    } finally {
      cancelLock.current=false;setCancelBusy(false);
    }
  };

  const toggleDetails = (tab:OrderInspectorTab="resumo") => {
    if (onSelect) {
      onSelect(tab);
      return;
    }
    if (!forceExpanded) setExpanded((value) => !value);
  };

  return (
    <article
      className={styles.card}
      data-attention={attention?.level || "none"}
      data-selected={selected}
      data-inspector={inspector}
      data-terminal={terminal ? terminalTone : "active"}
      data-stage={stageTone}
      data-updating={updating}
      data-density={inspector ? "inspector" : density}
      onClick={terminal && onSelect ? ()=>onSelect("resumo") : undefined}
      style={{ "--status-color": getColorByStatus(pedido.status) } as React.CSSProperties}
    >
      <div className={styles.top}>
        <div>
          <div className={styles.status}><span className={styles.statusDot} aria-hidden="true" />{statusAtual === "Finalizado" ? (pickup?"Pedido retirado":"Pedido entregue") : statusAtual === "Cancelado" ? "Pedido cancelado" : accepted ? (statusAtual === "Agendado" ? "Agendado e aceito" : "Aceito · aguardando preparo") : statusTitle(pedido.status, pickup)}</div>
          <div className={styles.orderIdRow}>
            <div className={styles.orderId}>#{shortOrderId}</div>
            {inspector && <button
              type="button"
              className={styles.copyMini}
              onClick={(event) => { event.stopPropagation(); void copyValue("order", String(pedido.id)); }}
              aria-label="Copiar ID do pedido"
              title="Copiar ID do pedido"
            >
              {copiedKey === "order" ? <Check size={13}/> : <Copy size={13}/>}
            </button>}
          </div>
        </div>
        <div className={styles.time}>
          <span>{formatarData(pedido.data)}</span>
          <b>{ageLabel(pedido)}</b>
        </div>
      </div>

      {orderBadges.length > 0 && (
        <div className={styles.orderBadges} aria-label="Origem e contexto do pedido">
          {orderBadges.map((badge) => <span key={badge.key} data-tone={badge.tone}>{badge.label}</span>)}
        </div>
      )}

      {statusAtual === "Agendado" && scheduledLabel && (
        <div className={styles.scheduledNotice}>
          <span>AGENDADO</span>
          <strong>{scheduledLabel}</strong>
          <small>{pickup ? "Retirada programada" : "Entrega programada"}</small>
        </div>
      )}

      {scheduledUrgency && (
        <div className={styles.scheduledUrgency} data-level={scheduledUrgency.level} role="status">
          <strong>{scheduledUrgency.label}</strong>
          <span>{scheduledUrgency.detail}</span>
        </div>
      )}

      {hasLogisticsLink && !terminal && (
        <div className={styles.logisticsMini} data-next={logisticsPosition.kind === "next"}>
          <div className={styles.logisticsMiniCopy}>
            <span>DFL ENTREGAS</span>
            <strong>{logisticsSummary}</strong>
            {pedido.deliveryMotoboyName && <small>{String(pedido.deliveryMotoboyName)}</small>}
          </div>
          <DflButton variant="route" className={styles.bridgeAction} onClick={(event) => { event.stopPropagation(); handleOpenDflEntregas(); }}>Abrir no Entregas</DflButton>
        </div>
      )}

      {commercialCompletionPending && (
        <div className={styles.logisticsDoneNotice}>
          <strong>Entrega concluída no DFL Entregas</strong>
          <span>As etapas comerciais ainda estão pendentes. Avance o pedido normalmente até Finalizado.</span>
        </div>
      )}

      {attention && <div className={styles.attention} data-level={attention.level}>{attention.label}</div>}

      <button
        className={styles.summary}
        type="button"
        aria-expanded={isExpanded}
        onClick={(event) => { event.stopPropagation(); toggleDetails(); }}
      >
        <div className={styles.summaryMain}>
          <div className={styles.summaryMeta}>
            <span>{statusAtual==="Agendado"?`${fulfillmentLabel} AGENDADA`:fulfillmentLabel}</span>
            <i aria-hidden="true" />
            <b>{itemCount} {itemCount === 1 ? "item" : "itens"}</b>
          </div>
          <h3>{customerName}</h3>
          {!inspector && !terminal && queuePreviewItems.length > 0 && (
            <div className={styles.queuePreview}>
              {queuePreviewItems.map((item, index) => (
                <b key={`${item.name}-${index}`}>
                  {item.quantity}× {item.name}
                </b>
              ))}
              {itens.length > queuePreviewItems.length && (
                <small>+{itens.length - queuePreviewItems.length} {itens.length-queuePreviewItems.length===1?"item":"itens"}</small>
              )}
            </div>
          )}
          {!inspector && !terminal && (generalNote || notedItems.length > 0) && (
            <div className={styles.queueObservation}>
              <TriangleAlert size={13} aria-hidden="true" />
              <span>{[generalNote ? "Observação geral" : "", notedItems.length ? itemNoteLabel : ""].filter(Boolean).join(" · ")}{generalNote&&<small className={styles.notePreview}>{generalNote}</small>}{notedItems.length>0&&<small className={styles.notePreview}><b>{notedItems[0].name}:</b> {notedItems[0].observation}</small>}</span>
            </div>
          )}
          <span className={styles.queueAddress} title={addressLabel || "Endereço não informado"}>
            {inspector ? (addressLabel || "Endereço não informado") : (addressSummary || "Endereço não informado")}
          </span>
        </div>
        <div className={styles.summaryTotal}>
          <strong>{formatBRL(total)}</strong>
          {!terminal && <><span>{paymentLabel(pedido.metodoPagamento)}</span>{!(isPixOrder(pedido)&&!pixPaid(pedido))&&<small className={styles.paymentState} data-confirmed={pixPaid(pedido)}>{paymentState}</small>}</>}
          <span>{isExpanded ? (inspector ? "Em foco" : "Fechar") : "Detalhes"}</span>
        </div>
      </button>

      {!inspector&&(generalNote||notedItems.length>0)&&<div className={styles.noteShortcuts}>{generalNote&&<button type="button" onClick={()=>toggleDetails("resumo")}><MessageSquareText size={15}/> Ver observação geral</button>}{notedItems.length>0&&<button type="button" onClick={()=>toggleDetails("itens")}><ReceiptText size={15}/> {itemNoteLabel}</button>}</div>}
      {copyFailed&&<p className={styles.copyFailure} role="alert">Não foi possível copiar. Selecione o texto ou tente novamente.</p>}
      {isPixOrder(pedido)&&<AdminPixConfirmation key={pedido.id} order={pedido}/>}
      {isExpanded && (
        <div className={styles.details}>
          {inspector && !terminal && (
            <div className={styles.stageTrack} aria-label={`Etapa atual: ${statusTitle(pedido.status, pickup)}`}>
              {stages.map((stage, index) => (
                <span key={stage} data-done={index <= currentStageIndex} data-current={index === currentStageIndex} title={stage} />
              ))}
            </div>
          )}

          {inspector && (
            <nav className={styles.inspectorTabs} aria-label="Detalhes do pedido" data-r83="true">
              {[
                ["resumo", "Resumo", <Info size={15} key="i" />],
                ["itens", "Itens", <ReceiptText size={15} key="it" />],
                ["cliente", "Cliente", <UserRound size={15} key="c" />],
                ["entrega", pickup ? "Retirada" : "Entrega", <MapPin size={15} key="e" />],
                ["pagamento", "Pagamento", <CreditCard size={15} key="p" />],
              ].map(([key, label, icon]) => (
                <button
                  key={String(key)}
                  type="button"
                  data-active={inspectorTab === key}
                  aria-pressed={inspectorTab === key}
                  aria-label={`Abrir aba ${String(label)} do pedido`}
                  onClick={(event) => {
                    event.stopPropagation();
                    haptic("step");
                    setInspectorTab(key as typeof inspectorTab);
                  }}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </nav>
          )}

          {(!inspector || inspectorTab === "resumo") && generalNote && (
            <section className={styles.priorityNote} aria-label="Observação geral do pedido">
              <strong><MessageSquareText size={16} aria-hidden="true" /> Observação geral</strong>
              <p>{generalNote}</p>
            </section>
          )}
          {inspector && inspectorTab === "resumo" && (
            <section className={styles.summaryAddress}>
              <strong><MapPin size={16} aria-hidden="true" /> {pickup ? "Retirada" : "Endereço de entrega"}</strong>
              <p>{addressLabel || "Endereço não informado"}</p>
              {!pickup && <button type="button" className={styles.iconBtn} onClick={event=>{event.stopPropagation();setInspectorTab("entrega")}}>Ver endereço e ações</button>}
            </section>
          )}
          {/* DFL-R70-ADMIN-ORDER-FOCUS: conferencia comercial sem alterar quantidades */}
          {inspector && inspectorTab === "resumo" && (
            <section className={styles.r70QuickOrder} aria-label="Conferência rápida de itens">
              <div className={styles.r70QuickOrderHead}>
                <strong>Itens do pedido</strong>
                <span>{itemCount} {itemCount === 1 ? "unidade" : "unidades"}</span>
              </div>
              {notedItems.length > 0 && <button type="button" className={styles.iconBtn} onClick={event=>{event.stopPropagation();setInspectorTab("itens")}}>{itemNoteLabel} · Ver itens</button>}
              <div className={styles.r70QuickOrderList}>
                {itens.map((item: any, index: number) => (
                  <div key={`${String(item.id || item.name || index)}-${index}`}>
                    <b>{Number(item.quantity || item.qtd || 1)}×</b>
                    <span>{String(item.name || item.nome || "Produto")}{item.observation && <span className={styles.inlineItemNote}>Obs.: {item.observation}</span>}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {inspector && inspectorTab === "resumo" && (
            <section className={styles.operationalCockpit}>
              <div className={styles.cockpitHead}>
                <div>
                  <span>VISÃO OPERACIONAL</span>
                  <strong>Pedido #{shortOrderId}</strong>
                </div>
                <span className={styles.originBadge}>{checkoutChannel === "site" || pedido.sourceSystem === "dfl_site" ? "PEDIDO DO SITE" : originLabel}</span>
              </div>

              <div className={styles.timeline}>
                {timeline.map(({ stage, state }) => (
                  <div key={stage} data-state={state}>
                    <span className={styles.timelineDot}>{state === "done" ? <Check size={11}/> : state === "current" ? <Clock3 size={11}/> : null}</span>
                    <div>
                      <strong>{stage}</strong>
                      <small>{state === "done" ? "Concluído" : state === "current" ? "Etapa atual" : "Pendente"}</small>
                    </div>
                  </div>
                ))}
              </div>

              <div className={styles.cockpitGrid}>
                <div>
                  <span className={styles.cockpitIcon}><MessageSquareText size={15}/></span>
                  <div><small>Mensagens</small><strong>{messageStatusLabel}</strong></div>
                </div>
                <div>
                  <span className={styles.cockpitIcon}><Route size={15}/></span>
                  <div><small>Logística</small><strong>{pickup ? "Retirada no balcão" : logisticsSummary}</strong></div>
                </div>
              </div>
            </section>
          )}

          {(!inspector || inspectorTab === "resumo") && (
            <div className={styles.inspectorSummaryGrid}>
              <div className={styles.inspectorMini}>
                <span className={styles.inspectorMiniIcon}><UserRound size={16} /></span>
                <div><small>Cliente</small><strong>{customerName}</strong><span>{telefone || "Telefone não informado"}</span></div>
              </div>
              <div className={styles.inspectorMini}>
                <span className={styles.inspectorMiniIcon}><PackageCheck size={16} /></span>
                <div><small>Etapa atual</small><strong>{accepted ? "Aceito · aguardando preparo" : statusTitle(pedido.status, pickup)}</strong><span>{ageLabel(pedido)}</span></div>
              </div>
              <div className={styles.inspectorMini}>
                <span className={styles.inspectorMiniIcon}><ShoppingBag size={16} /></span>
                <div><small>Pedido</small><strong>{itemCount} {itemCount === 1 ? "item" : "itens"}</strong><span>{fulfillmentLabel}</span></div>
              </div>
              <div className={styles.inspectorMini}>
                <span className={styles.inspectorMiniIcon}><CreditCard size={16} /></span>
                <div><small>Total</small><strong>{formatBRL(total)}</strong><span>{paymentLabel(pedido.metodoPagamento)} · {paymentState}</span></div>
              </div>
            </div>
          )}

          {(!inspector || inspectorTab === "cliente") && (
            <div className={styles.person}>
              <div className={styles.personIdentity}>
                <span className={styles.detailIcon}><UserRound size={16} /></span>
                <div><small>Cliente</small><strong>{customerName}</strong><div className={styles.phone}>{telefone || "Telefone não informado"}</div></div>
              </div>
              <div className={styles.metaActions}>
                {telefone && <button className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); void copyValue("phone", telefone); }} title="Copiar telefone">{copiedKey === "phone" ? <Check size={14}/> : <Copy size={14}/>}Copiar</button>}
                {telefone && <button className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); haptic("step"); openWhatsApp(); }} title="Abrir WhatsApp"><MessageCircle size={14} />WhatsApp</button>}
                {pedido.sourceSystem==="dfl_site"&&phoneCanonicalE164BR(telefone)&&<SiteMessagingRecovery key={pedido.id+"|"+telefone} orderId={pedido.id}/>}
                <DflButton variant="secondary" className={styles.iconBtn} onClick={(event) => { event.stopPropagation(); haptic("step"); imprimirPedido(pedido); }} title="Imprimir pedido"><Printer size={16} aria-hidden="true"/>Imprimir</DflButton>
              </div>
            </div>
          )}

          {(!inspector || inspectorTab === "entrega") && (
            <div className={styles.delivery}>
              <span className={styles.detailIcon}><MapPin size={16} /></span>
              <div className={styles.deliveryCopy}>
                <b>{pickup ? "RETIRADA NO BALCÃO" : "ENTREGA"}</b>
                <span>{addressLabel || "Endereço não informado"}</span>
                {!pickup&&<dl className={styles.addressFields}>{[["Rua",normalizedAddress.street],["Número",normalizedAddress.number],["Bairro",normalizedAddress.district],["Complemento",normalizedAddress.complement],["Referência",normalizedAddress.reference],["Cidade",normalizedAddress.city],["CEP",normalizedAddress.cep]].filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
                {!pickup && !inspectDistrict(normalizedAddress.district).valid && (
                  <small role="alert" style={{color:"#b45309",fontWeight:850}}><TriangleAlert size={13} style={{verticalAlign:"middle"}} /> Bairro ausente ou incompleto: confirme com o cliente antes de despachar.</small>
                )}
                {generalNote && inspector && (
                  <small className={styles.deliveryNote}>Observação geral: {generalNote}</small>
                )}
                {inspector && (
                  <div className={styles.deliveryActions}>
                    {!pickup && addressLabel && <button type="button" onClick={(event) => { event.stopPropagation(); void copyValue("address", addressLabel); }}>{copiedKey === "address" ? <Check size={13}/> : <Copy size={13}/>}Copiar endereço</button>}
                    {pedido.deliveryId && <button type="button" onClick={(event) => { event.stopPropagation(); void copyValue("delivery", String(pedido.deliveryId)); }}>{copiedKey === "delivery" ? <Check size={13}/> : <Copy size={13}/>}ID entrega</button>}
                    {hasLogisticsLink && <button type="button" onClick={(event) => { event.stopPropagation(); haptic("step"); handleOpenDflEntregas(); }}><ExternalLink size={13}/>Abrir DFL Entregas</button>}
                  </div>
                )}
              </div>
            </div>
          )}

          {(!inspector || inspectorTab === "itens") && (
            <div className={styles.items}>
              <div className={styles.detailSectionTitle}><ReceiptText size={15} /><span>Itens do pedido</span><b>{itemCount}</b></div>
              {itens.length ? itens.map((item, i) => (
                <div className={styles.item} key={`${item.name}-${i}`}>
                  <b>{item.quantity}x {item.name}</b>
                  {groupAddonUnits(item.selectedAddons).map((a) => <div className={styles.addon} key={`${a.id}-${a.name}`}>+ {a.quantity > 1 ? `${a.quantity}× ` : ""}{a.name}</div>)}
                  {item.observation && <div className={styles.obs}><strong>Observação deste item</strong><span>{item.observation}</span></div>}
                </div>
              )) : <span>Pedido antigo sem itens reconhecíveis.</span>}
            </div>
          )}

          {(!inspector || inspectorTab === "pagamento") && (
            <div className={styles.money}>
              <span className={styles.detailIcon}><CreditCard size={16} /></span>
              <div>
                <small>Pagamento</small>
                <b>{paymentLabel(pedido.metodoPagamento)}</b>
                <span className={styles.paymentState} data-confirmed={pixPaid(pedido)&&statusAtual!=="Cancelado"}>{paymentState}</span>
                <strong>{formatBRL(total)}</strong>
                {isPixOrder(pedido)&&pixPaid(pedido)&&typeof pedido.dflPixConfirmationAt==="string"&&Number.isFinite(Date.parse(pedido.dflPixConfirmationAt))&&<small>Pix confirmado em {new Date(pedido.dflPixConfirmationAt).toLocaleString("pt-BR")}{pedido.dflPixConfirmationSource==="dfl_entregas"?" · DFL Entregas":pedido.dflPixConfirmationSource==="dfl_site"?" · DFL Site":""}</small>}
                {inspector && (
                  <div className={styles.paymentBreakdown}>
                    {Number.isFinite(Number(pedido.subtotal)) && Number(pedido.subtotal) > 0 &&
                      <span><small>Produtos</small><b>{formatBRL(Number(pedido.subtotal))}</b></span>}
                    {Number.isFinite(Number(pedido.taxaEntrega)) && Number(pedido.taxaEntrega) > 0 &&
                      <span><small>Entrega</small><b>{formatBRL(Number(pedido.taxaEntrega))}</b></span>}
                    {Number.isFinite(Number(pedido.desconto)) && Number(pedido.desconto) > 0 &&
                      <span><small>Desconto</small><b>− {formatBRL(Number(pedido.desconto))}</b></span>}
                    {typeof pedido.cupom === "string" && pedido.cupom.trim() &&
                      <span><small>Cupom aplicado</small><b>{pedido.cupom}</b></span>}
                    <small>Forma escolhida no pedido — não confirma recebimento do pagamento.</small>
                  </div>
                )}
                {paymentLabel(pedido.metodoPagamento) === "DINHEIRO" && Number.isFinite(troco) && troco > 0 &&
                  <span className={styles.cash}>Troco para {formatBRL(troco)}</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {(next || canCancel || !inspector) && (
        <div className={styles.actions}>
          {next && <DflButton variant={next[2]==="blue"?"route":next[2]==="green"?"success":"primary"} disabled={updating} className={styles.primary} data-tone={next[2]} onClick={(event) => { event.stopPropagation(); updateStatus(pedido.id, next[0], pedido); }}>{updating ? "Atualizando…" : next[1]}</DflButton>}
          {!inspector && !terminal && <DflButton variant="secondary" className={styles.detailsAction} disabled={updating} onClick={(event) => { event.stopPropagation(); toggleDetails(); }}>Detalhes</DflButton>}
          {!inspector&&!terminal&&<DflButton variant="secondary" className={styles.queuePrint} onClick={event=>{event.stopPropagation();haptic("step");imprimirPedido(pedido);}}><Printer size={16} aria-hidden="true"/>Imprimir</DflButton>}
          {canCancel && !cancelConfirm && <DflButton variant="danger" disabled={updating} className={styles.cancel} data-danger="true" onClick={(event) => {
            event.stopPropagation();
            haptic("step");
            setCancelConfirm(true);
          }}>Cancelar</DflButton>}
        </div>
      )}

      {pauseSuggestions.length > 0 && statusAtual === "Cancelado" && (
        <section className={styles.cancelConfirmPanel} aria-label="Revisar produtos indisponíveis">
          <div><strong>Pedido cancelado. Revisar disponibilidade?</strong><small>Selecione somente os produtos realmente indisponíveis. Nenhum produto será pausado automaticamente.</small></div>
          <div>
            {pauseSuggestions.map(product => (
              <label key={product.id} style={{display:"flex",alignItems:"center",gap:8,marginTop:8}}>
                <input type="checkbox" checked={pauseSelected.includes(product.id)} onChange={event => setPauseSelected(previous => event.target.checked ? [...previous,product.id] : previous.filter(id => id !== product.id))}/>
                <span>{product.name}</span>
              </label>
            ))}
          </div>
          <div className={styles.cancelConfirmActions}>
            <button type="button" onClick={() => {setPauseSuggestions([]);setPauseSelected([]);}}>Agora não</button>
            <button type="button" disabled={!pauseSelected.length} onClick={() => {
              if (typeof window !== "undefined") {
                window.sessionStorage.setItem("dfl:catalog-pause-review",JSON.stringify(pauseSuggestions.filter(product => pauseSelected.includes(product.id))));
                window.location.assign("/admin?stage=catalogo");
              }
            }}>Revisar no cardápio ({pauseSelected.length})</button>
          </div>
          <small>A pausa definitiva é feita no editor do cardápio, após conferir cada produto. Combos e ingredientes não são modificados aqui.</small>
        </section>
      )}

      {cancelConfirm && (
        <div className={styles.cancelIntelligence} onClick={(event) => { event.stopPropagation(); if(!cancelLock.current) setCancelConfirm(false); }} onKeyDown={(event) => {if(event.key==="Escape"){event.preventDefault();event.stopPropagation();if(!cancelLock.current)setCancelConfirm(false);}if(event.key==="Tab"){const controls=Array.from(cancelDialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),textarea:not(:disabled),input:not(:disabled),[tabindex=\"0\"]")??[]);const first=controls[0],last=controls.at(-1);if(first&&last&&((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last))){event.preventDefault();(event.shiftKey?last:first).focus();}}}}>
          <section ref={cancelDialogRef} className={styles.cancelSheet} onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Cancelar pedido">
            <header>
              <div><TriangleAlert size={20}/><div><strong>Cancelar pedido</strong><small>Informe o motivo para manter o histórico da operação.</small></div></div>
              <button type="button" ref={cancelCloseRef} disabled={cancelBusy} onClick={() => setCancelConfirm(false)} aria-label="Fechar cancelamento"><X size={18}/></button>
            </header>
            <div className={styles.cancelReasons}>
              {ORDER_CANCELLATION_REASONS.map((reason) => {
                const Icon = reason.code === "store_closed" ? Store
                  : reason.code === "item_unavailable" ? PackageX
                  : reason.code === "courier_unavailable" ? Bike
                  : reason.code === "high_demand" ? Gauge
                  : reason.code === "operational_issue" ? Wrench
                  : reason.code === "customer_unreachable" ? PhoneOff
                  : reason.code === "customer_request" ? UserRoundX
                  : MessageSquareText;
                return <button key={reason.code} type="button" data-selected={cancelReasonCode === reason.code} aria-pressed={cancelReasonCode === reason.code} onClick={() => setCancelReasonCode(reason.code)}>
                  <Icon size={18}/><span>{reason.label}</span>
                </button>;
              })}
            </div>
            {cancelReasonCode === "item_unavailable" && (
              <div className={styles.cancelNotice}><AlertTriangle size={16}/><span>Os itens do pedido serão registrados no cancelamento. Pausar produto no cardápio continua sendo uma ação separada para evitar alterações acidentais em combos.</span></div>
            )}
            {cancelReasonCode && (
              <div>
                <label htmlFor={`cancel-public-${pedido.id}`}>Explicação adicional ao cliente (opcional)</label>
                <textarea id={`cancel-public-${pedido.id}`} value={cancelPublicNote} onChange={(event) => setCancelPublicNote(event.target.value)} placeholder="Ex.: infelizmente o ingrediente principal acabou hoje." maxLength={240}/>
                <small>Esta informação aparece em Meus Pedidos e no evento enviado à integração. Não inclua dados internos.</small>
                <label htmlFor={`cancel-internal-${pedido.id}`}>Observação interna (opcional)</label>
                <textarea id={`cancel-internal-${pedido.id}`} value={cancelNote} onChange={(event) => setCancelNote(event.target.value)} placeholder="Anotação exclusiva da operação…" maxLength={240}/>
              </div>
            )}
            <footer>
              <button type="button" disabled={cancelBusy} onClick={() => {if(!cancelLock.current)setCancelConfirm(false)}}>Voltar</button>
              <DflButton variant="danger" disabled={!cancelReasonCode || cancelBusy || updating} onClick={() => void confirmCancellation()}>
                {cancelBusy ? "Cancelando…" : "Confirmar cancelamento"}
              </DflButton>
            </footer>
          </section>
        </div>
      )}
</article>
  );
}

// DFL-R83-INSPECTOR-NAV: accessible tabs and mobile hierarchy
