"use client";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { useEffect,useState } from "react";
import { DflButton } from "@/components/ui/DflButton";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { normalizarStatus } from "@/lib/orderUtils";
import { orderDateToDate } from "@/lib/orderCompat";
import { isPublicRouteFresh,publicOrderPresentation,sitePublicStage } from "@/lib/publicOrderProjection";
import { deliveryTrackingPresentation } from "@/lib/deliveryTracking";
import { isPixPaymentPending, BAO_PIX_PENDING_LINE, BAO_PIX_INFORMED_LINE, BAO_PIX_PROOF_LINE } from "@/lib/baoMoments";
import { Sparkles } from "lucide-react";
import { trackingPositionObservedAt } from "@/lib/integration/trackingPositionRevision";
import { BaoNote } from "@/components/ui/BaoNote";
import styles from "./ActiveOrderBanner.module.css";
export function ActiveOrderBanner(){
 const currentUser=useAuthStore(s=>s.currentUser),openModal=useUIStore(s=>s.openModal); const {activeOrders,loading,error,activeStale}=useCustomerOrders(currentUser);
 const stats=useCustomerOrderStats();
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{if(!currentUser||!activeOrders.length)return;const sync=()=>{if(document.visibilityState==="visible")setNow(Date.now())};sync();const timer=window.setInterval(sync,30000);document.addEventListener("visibilitychange",sync);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",sync)}},[currentUser,activeOrders.length]);
 if(!currentUser||loading)return null;
 // Quem nunca pediu não precisa de aviso de falha de acompanhamento no topo do cardápio.
 if(error&&!activeOrders.length&&stats.initialized&&!stats.error&&stats.total===0)return null;
 if(error&&!activeOrders.length)return <section className={styles.banner} aria-label="Acompanhamento temporariamente indisponível"><div className={styles.top}><div><span className={styles.eyebrow}>Acompanhamento</span><strong>Não conseguimos atualizar seus pedidos agora</strong></div></div><p>Não foi possível consultar a situação atual. Tente novamente em Meus pedidos.</p><div className={styles.bottom}><span>Seu pedido não foi alterado.</span><DflButton variant="secondary" onClick={()=>openModal("orders")}>Ver pedidos</DflButton></div></section>;
 if(!activeOrders.length)return null; const order=activeOrders[0],pickup=order.tipoEntrega==="pickup",status=normalizarStatus(order.status),extra=activeOrders.length-1,tracking=deliveryTrackingPresentation(order);
 const routeTime=trackingPositionObservedAt(order.deliveryTrackingPositionRevision,orderDateToDate(order.deliveryTrackingLastEventAt));
 const routeFresh=isPublicRouteFresh(routeTime?.getTime(),activeStale,now);
 const routeStale=tracking.visible&&(tracking.tone==="next"||tracking.tone==="route")&&!routeFresh;
 const publicState=publicOrderPresentation(sitePublicStage(status,Boolean(order.acceptedAt),order.scheduledFor),pickup?"pickup":"delivery",routeFresh);
 return <section className={`${styles.banner} ${tracking.visible?styles.tracking:""}`} data-tone={routeStale?"commercial":tracking.visible?tracking.tone:"commercial"} aria-label="Pedido em andamento">
  <div className={styles.top}><div><span className={styles.eyebrow}>{routeStale?"Rota em atualização":tracking.visible?tracking.eyebrow:(status==="Agendado"?"Pedido agendado":"Pedido em andamento")}</span><strong>{routeStale?"Última posição registrada":tracking.visible?tracking.title:publicState.title}</strong></div><span className={styles.id}>#{String(order.id).slice(-8).toUpperCase()}</span></div>
  <p>{routeStale?"A rota ainda precisa de uma nova atualização. A posição pode ter mudado.":tracking.visible?tracking.description:publicState.description}</p>{tracking.detail&&!routeStale&&<div className={styles.deliveryDetail}>{tracking.detail}</div>}{tracking.visible&&tracking.tone==="issue"&&<a className={styles.deliveryHelp} href={businessWhatsAppUrl(`Oi! Quero falar sobre a entrega do pedido #${String(order.id).slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</a>}
  {isPixPaymentPending(order as Record<string,unknown>)&&!activeStale&&<div className={styles.baoLine} role="status"><BaoNote tone="light">{(line=><p><b>{line.title}</b> · {line.text}</p>)(order.pixProofReceivedAt?BAO_PIX_PROOF_LINE:order.pixPaymentInformedAt?BAO_PIX_INFORMED_LINE:BAO_PIX_PENDING_LINE)}</BaoNote></div>}
  <div className={styles.bottom}><span>{activeStale?"Última informação confirmada":extra>0?`+ ${extra} outro${extra>1?"s":""} em andamento`:tracking.visible&&routeTime?`Posição às ${routeTime.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}`:"Atualiza automaticamente"}</span><DflButton variant="primary" onClick={()=>openModal("orders",{orderId:order.id,tab:"active"})}>Acompanhar</DflButton></div>
 </section>;
}
