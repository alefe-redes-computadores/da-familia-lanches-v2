"use client";
import { customerPaymentLine, pixMomentOf, pixOnDeliveryLabel } from "@/lib/pixMoment";
import { scheduleFailureNotice } from "@/lib/scheduleNotice";
import { describeAgreement } from "@/lib/orderAgreement";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { DflButton } from "@/components/ui/DflButton";
import { PixLater, PixOffer } from "@/components/ui/PixAdvance";
import { CustomerPushPreference } from "@/components/home/CustomerPushPreference";
import { useEffect, useMemo, useRef, useState } from "react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { ShoppingBag, ChefHat, PackageCheck, Bike, Clock3, CheckCircle2, XCircle, RefreshCw, ChevronRight, Smartphone, Info } from "lucide-react";
import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useCatalog } from "@/hooks/useCatalog";
import { useCustomerOrders, type CustomerOrder } from "@/hooks/useCustomerOrders";
import {planOrderRepeat,repeatPlanDescription,cartSignature} from "@/lib/orderRepeatPlan";
import { getOrderItems, normalizeText, orderDateToDate, normalizePaymentMethod, formatHistoricalOrderTotal } from "@/lib/orderCompat";
import { formatarData, normalizarStatus } from "@/lib/orderUtils";
import { nextCustomerMessage, statusDescription, statusReached, statusTitle, timelineSteps } from "@/lib/orderStatus";
import { isPixOrder,pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { trackingPositionObservedAt } from "@/lib/integration/trackingPositionRevision";
import { deliveryTrackingPresentation, isOrderPaid } from "@/lib/deliveryTracking";
import { redeliveryView, type RedeliveryView } from "@/lib/redelivery";
import { RedeliveryBox } from "@/components/ui/RedeliveryBox";
import { isPublicRouteFresh,publicOrderPresentation,sitePublicStage } from "@/lib/publicOrderProjection";
import { TrackingLinkEntry } from "@/components/tracking/TrackingLinkEntry";
import { LinkedGuestOrders } from "./LinkedGuestOrders";
import { OrderComposition } from "./OrderComposition";
import { cancellationDisplay } from "@/lib/orderCancellation";
import { cancelCustomerScheduledOrder, rescheduleCustomerOrder } from "@/lib/orderRepository";
import { getOrderScheduleSlots, scheduleHumanLabel, type OrderScheduleSlot } from "@/lib/orderScheduling";
import styles from "./OrdersModal.module.css";
import { useVisualCampaign } from "@/components/layout/visualCampaignContext";
import { campaignMessage } from "@/lib/campaignMessages";
import { readGuestOrders, updateGuestOrderStatus, type GuestOrderMemory } from "@/lib/guestContinuity";
import { DflNotice } from "@/components/ui/DflNotice";
import { BaoHint, BaoNote } from "@/components/ui/BaoNote";

const TERMINAL=new Set(["Finalizado","Cancelado"]);
function stepLabel(step:string,pickup:boolean){const t=statusTitle(step,pickup).replace("Pedido ","");return /saiu/i.test(t)?"A caminho":/pronto/i.test(t)?"Pronto":/em preparo/i.test(t)?"Preparo":t.charAt(0).toUpperCase()+t.slice(1)}
function statusIconFor(status:string){return status==="Finalizado"?CheckCircle2:status==="Cancelado"?XCircle:status==="Em Produção"?ChefHat:status==="Pronto"?PackageCheck:status==="Saiu para Entrega"?Bike:Clock3}

function lastStatusTime(order: CustomerOrder) {
  const history=Array.isArray(order.statusHistory)?order.statusHistory:[];
  const times=[order.statusUpdatedAt,order.deliveryTrackingLastEventAt,...history.map(entry=>entry?.at)].map(orderDateToDate).filter((date):date is Date=>date!==null);
  return times.length?new Date(Math.max(...times.map(date=>date.getTime()))):null;
}
function publicOrderSummary(order:CustomerOrder){
 const delivery=order.deliverySnapshot&&typeof order.deliverySnapshot==="object"?order.deliverySnapshot:{};
 const clean=(value:unknown)=>typeof value==="string"?value.trim():"";
 const pickup=order.tipoEntrega==="pickup";
 const address=pickup?"Retirada no balcão":[[clean(delivery.street),clean(delivery.number)].filter(Boolean).join(", "),clean(delivery.district)].filter(Boolean).join(" · ");
 const method=normalizePaymentMethod(order.metodoPagamento);
 return {address:address||(!pickup?clean(order.endereco):""),payment:method==="pix"?"Pix":method==="cartao"?"Cartão":method==="dinheiro"?"Dinheiro":"",note:clean(order.observacao),agreed:describeAgreement(order.agreement).join(" · ")};
}

/** Unidades do pedido, como a sacola conta (linha sem quantidade vale uma). */
const orderUnits=(items:readonly {quantity?:unknown}[])=>items.reduce((sum,item)=>sum+(Number(item.quantity)>0?Math.round(Number(item.quantity)):1),0);
export function OrdersModal(){
 const user=useAuthStore(s=>s.currentUser),loading=useAuthStore(s=>s.loading),close=useUIStore(s=>s.closeModal);
 if(loading)return <ModalBase title="Meus pedidos" onClose={close} tone="light"><div className={styles.body} role="status">Conferindo sua sessão…</div></ModalBase>;
 return <OrdersScoped key={user?.uid??"guest"}/>;
}
function OrdersScoped(){
 const campaign=useVisualCampaign();
 const {closeModal,openModal,modalData}=useUIStore(); const {currentUser}=useAuthStore(); const {items:cartItems,replaceItems}=useCartStore(); const {products,addons,source:catalogSource,loading:catalogLoading,error:catalogError,reload:reloadCatalog}=useCatalog({ sellable: true });
 const seasonal=campaignMessage(campaign,"confirmation",{nome:currentUser?.displayName});
 const catalogReady=!catalogLoading&&!catalogError&&catalogSource==="hybrid";
 const modalTarget=(modalData&&typeof modalData==="object"&&!Array.isArray(modalData)?modalData:null) as {orderId?:string;tab?:"active"|"history"}|null;
 const {orders,activeOrders,pastOrders,loading,error,historyLoading,historyReady,hasMore,loadMore,activeStale,lastConfirmedAt,retry}=useCustomerOrders(currentUser); const [guestOrders,setGuestOrders]=useState<GuestOrderMemory[]>([]); const [notice,setNotice]=useState(""); const [repeatTarget,setRepeatTarget]=useState<{id:string;cart:string;plan:string}|null>(null); const [tab,setTab]=useState<"active"|"history">("active"); const [scheduleTarget,setScheduleTarget]=useState<string|null>(null);const [scheduleChoice,setScheduleChoice]=useState(""); const [scheduleSlots,setScheduleSlots]=useState<OrderScheduleSlot[]>([]); const [scheduleBusy,setScheduleBusy]=useState(false); const [cancelTarget,setCancelTarget]=useState<string|null>(null); // DFL-R57-CANCEL-DIALOG
 const visible=useMemo(()=>tab==="active"?activeOrders:pastOrders,[activeOrders,pastOrders,tab]);
 const catalogById=useMemo(()=>new Map(products.map(product=>[product.id,product])),[products]);
 // Pedido sem o código do produto: a foto só vem se o nome for exatamente o do catálogo.
 const catalogByName=useMemo(()=>new Map(products.map(product=>[product.name.trim().toLocaleLowerCase("pt-BR"),product])),[products]);
 const [routeNow,setRouteNow]=useState(()=>Date.now());
 const [guestRefreshFailed,setGuestRefreshFailed]=useState(false);
 const guestRetry=useRef<()=>void>(()=>{});
 useEffect(()=>{if(!currentUser||!activeOrders.length)return;const update=()=>{if(document.visibilityState==="visible")setRouteNow(Date.now())};update();const timer=window.setInterval(update,30000);document.addEventListener("visibilitychange",update);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",update)}},[currentUser,activeOrders.length]);
 useEffect(()=>{if(modalTarget?.tab)setTab(modalTarget.tab)},[modalTarget?.tab]);
 // Aviso de pedido (push): rola até o pedido avisado e o destaca por alguns segundos. Se ele estiver no outro grupo, troca a aba.
 useEffect(()=>{let id:string|null=null;try{id=sessionStorage.getItem("dfl-focus-order-v1")}catch{/* opcional */}
  if(!id)return;
  if(![...activeOrders,...pastOrders].some(o=>String(o.id)===id))return;
  if(!visible.some(o=>String(o.id)===id)){setTab(activeOrders.some(o=>String(o.id)===id)?"active":"history");return;}
  try{sessionStorage.removeItem("dfl-focus-order-v1")}catch{/* opcional */}
  const target=id,frame=window.requestAnimationFrame(()=>{const el=Array.from(document.querySelectorAll<HTMLElement>("[data-order-id]")).find(e=>e.dataset.orderId===target);if(!el)return;el.scrollIntoView({block:"center",behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});el.setAttribute("data-focused","true");window.setTimeout(()=>el.removeAttribute("data-focused"),4000);});
  return()=>window.cancelAnimationFrame(frame);
 },[activeOrders,pastOrders,visible]);
 useEffect(()=>{const sync=()=>setGuestOrders(readGuestOrders());sync();window.addEventListener("dfl:guest-continuity",sync);return()=>window.removeEventListener("dfl:guest-continuity",sync)},[]);
 useEffect(()=>{if(!historyReady && currentUser)void loadMore()},[currentUser,historyReady,loadMore]);
 // Consulta sob demanda: só enquanto a tela de pedidos do convidado está aberta e visível.
 // O identificador do pedido não é suficiente: o servidor também exige a chave aleatória
 // guardada no aparelho. Não realiza escutas permanentes nem lê endereços do cliente.
 useEffect(()=>{
   if(currentUser)return;
   let alive=true, working=false;
   let cursor=0;
   const refresh=async()=>{
     if(!alive||working||document.visibilityState!=="visible"||navigator.onLine===false)return;
     const pending=readGuestOrders().filter(o=>o.trackingKey && Date.now()-o.createdAt<14*86400000 && !TERMINAL.has(normalizarStatus(o.status)));
     if(!pending.length)return;
     // Mantém o orçamento de até três consultas por ciclo e alterna todos os elegíveis.
     const batch=Array.from({length:Math.min(3,pending.length)},(_,i)=>pending[(cursor+i)%pending.length]);
     cursor=(cursor+batch.length)%pending.length;
     working=true;
     try {
       const outcomes=await Promise.allSettled(batch.map(async order=>{
         const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),9000);
         try {
           const response=await fetch("/api/customer/guest-order-status",{
             method:"POST",headers:{"Content-Type":"application/json"},
             body:JSON.stringify({orderId:order.id,trackingKey:order.trackingKey}),
             signal:controller.signal,cache:"no-store"
           });
           if(!response.ok)throw Error("STATUS_NOT_CONFIRMED");
           const data=await response.json() as {ok?:boolean;accepted?:boolean;status?:string;cancelPublicMessage?:string;deliveryTrackingEvent?:string;pixConfirmed?:boolean;deliveryResumed?:boolean;resumedFeeCents?:number|null;resumedFeePaid?:boolean;redelivery?:{state:string;version:number;feeCents:number|null};paymentMethod?:string;pixMoment?:string;pixKey?:string};
           if(!data.ok||typeof data.status!=="string")throw Error("STATUS_NOT_CONFIRMED");
           if(alive&&!updateGuestOrderStatus(order.id,data.status,{accepted:data.accepted,paymentMethod:data.paymentMethod,pixMoment:data.pixMoment,pixKey:data.pixKey,cancelPublicMessage:data.cancelPublicMessage,deliveryTrackingEvent:data.deliveryTrackingEvent,pixConfirmed:data.pixConfirmed,deliveryResumed:data.deliveryResumed,resumedFeeCents:data.resumedFeeCents,resumedFeePaid:data.resumedFeePaid,redelivery:data.redelivery}))throw Error("LOCAL_STATUS_NOT_CONFIRMED");
         } finally {window.clearTimeout(timer)}
       }));
       // Falhas de rede não substituem status conhecido nem marcam pedido como entregue.
       if(alive)setGuestRefreshFailed(outcomes.some(o=>o.status==="rejected"));
     } finally {working=false}
   };
   let timer: number | undefined;
   const stopPolling=()=>{if(timer!==undefined){window.clearInterval(timer);timer=undefined}};
   const startPolling=()=>{
     if(timer!==undefined||document.visibilityState!=="visible"||navigator.onLine===false)return;
     timer=window.setInterval(()=>{void refresh()},90000);
   };
   guestRetry.current=()=>{void refresh()};void refresh();startPolling();
   const onResume=()=>{
     if(document.visibilityState!=="visible"||navigator.onLine===false){stopPolling();return;}
     startPolling();void refresh();
   };
   window.addEventListener("online",onResume);
   window.addEventListener("offline",onResume);
   document.addEventListener("visibilitychange",onResume);
   return()=>{alive=false;guestRetry.current=()=>{};stopPolling();window.removeEventListener("online",onResume);window.removeEventListener("offline",onResume);document.removeEventListener("visibilitychange",onResume)};
 },[currentUser]);
 const requestRepeat=(order:CustomerOrder)=>{
  if(!catalogReady){setNotice("Atualize o cardápio antes de repetir o pedido.");void reloadCatalog();return;}
  const plan=planOrderRepeat(order,products,addons);
  if(!plan.items.length){setNotice("Os itens desse pedido não estão disponíveis no cardápio atual.");return;}
  setRepeatTarget({id:order.id,cart:cartSignature(useCartStore.getState().items),plan:plan.signature});
 };
 const repeat=(order:CustomerOrder)=>{
  if(!repeatTarget||repeatTarget.id!==order.id||useAuthStore.getState().currentUser?.uid!==currentUser?.uid)return;
  if(!catalogReady){setNotice("O cardápio precisa de atualização. Sua sacola foi preservada.");setRepeatTarget(null);return;}
  const plan=planOrderRepeat(order,products,addons);
  if(!plan.items.length||repeatTarget.plan!==plan.signature||repeatTarget.cart!==cartSignature(useCartStore.getState().items)){setNotice("O cardápio ou a sacola mudou. Confira novamente antes de repetir.");setRepeatTarget(null);return;}
  replaceItems(plan.items);setRepeatTarget(null);closeModal();openModal("cart");
 };
 return <ModalBase title="Meus pedidos" onClose={closeModal} tone="light"><div className={styles.body}>
   <TrackingLinkEntry compact />
   {currentUser&&<LinkedGuestOrders key={currentUser.uid} user={currentUser}/>}
   {error&&<DflNotice tone="error" actionLabel="Tentar novamente" onAction={retry}>{error}</DflNotice>}{currentUser&&activeStale&&!loading&&<div className={styles.notice} role="status">Mostrando apenas informações já confirmadas. {lastConfirmedAt?`Última consulta confirmada: ${new Date(lastConfirmedAt).toLocaleString("pt-BR")}.`:"Aguardando conexão com seus pedidos."}<button type="button" onClick={retry}>Atualizar</button></div>}{notice&&<div className={styles.notice}>{notice}</div>}
   {loading&&<div className={styles.loading}>Conectando aos seus pedidos…</div>}
   {!currentUser&&guestOrders.length>0&&<>{guestRefreshFailed&&<div className={styles.notice} role="status">Alguns pedidos não puderam ser atualizados. Os últimos dados salvos foram preservados. <button type="button" onClick={()=>guestRetry.current()}>Tentar novamente</button></div>}<details className={styles.guestIntro}><summary><Smartphone size={18} aria-hidden="true"/><span>Pedidos deste aparelho</span><Info size={18} aria-hidden="true"/></summary><p>Acompanhe os pedidos feitos sem entrar na sua conta. Até 20 pedidos ficam salvos neste aparelho. Os recentes e em andamento são atualizados enquanto esta tela está aberta; os demais mostram a última informação disponível. Confira a hora de atualização em cada pedido.</p></details><div className={styles.list}>{guestOrders.map(order=>{const gStatus=normalizarStatus(order.status),gPickup=order.deliveryMode==="pickup",gActive=!TERMINAL.has(gStatus),GIcon=statusIconFor(gStatus),gFailed=gActive&&order.deliveryTrackingEvent==="delivery.failed",gPublic=publicOrderPresentation(sitePublicStage(gStatus,order.accepted===true),gPickup?"pickup":"delivery",false),gBack=gActive&&!gFailed&&!gPickup&&order.deliveryResumed?deliveryTrackingPresentation({status:order.status,deliveryTrackingEvent:order.deliveryTrackingEvent,deliveryResumed:true,resumedFeeCents:order.resumedFeeCents,resumedFeePaid:order.resumedFeePaid,pixConfirmed:order.pixConfirmed}):null;return <article className={`${styles.card} ${gActive?styles.activeCard:styles.historyCard}`} key={order.id}><div className={styles.head}><div><div className={styles.orderId}>Pedido #{String(order.id).slice(-8).toUpperCase()}</div><span className={styles.date}>{new Date(order.createdAt).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"})} · {new Date(order.createdAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</span></div><span className={styles.total}>{formatHistoricalOrderTotal(order)}</span></div><div className={styles.statusRow}><span className={styles.statusIcon} data-state={gActive?"active":gStatus==="Cancelado"?"cancelled":"done"} aria-hidden="true"><GIcon size={22}/></span><div className={styles.statusCopy}><div className={styles.statusTitle}>{gFailed?"Precisamos da sua ajuda":gStatus==="Pendente"?gPublic.title:statusTitle(order.status,gPickup)}</div><div className={styles.statusDesc}>{gFailed?(order.redelivery?"Não conseguimos concluir a entrega.":"Não conseguimos concluir a entrega. Fale com a loja se precisar."):order.cancelPublicMessage || (order.scheduledLabel?`Agendado para ${order.scheduledLabel}`:gStatus==="Pendente"?gPublic.description:statusDescription(gStatus,gPickup))}</div></div></div>{gStatus!=="Cancelado"&&customerPaymentLine(order.paymentMethod,order.pixMoment,order.pixConfirmed===true,gPickup)&&<p className={styles.pixLater} data-guest-payment>{customerPaymentLine(order.paymentMethod,order.pixMoment,order.pixConfirmed===true,gPickup)}</p>}{gActive&&order.paymentMethod==="pix"&&order.pixConfirmed!==true&&<PixOffer anticipated={order.pixMoment==="antecipado"} orderId={order.id} pixKey={order.pixKey} proofUrl={businessWhatsAppUrl(`Oi! Fiz o Pix do pedido #${order.id.slice(-8).toUpperCase()}. Vou enviar o comprovante.`)}/>}{gActive&&!gFailed&&gStatus!=="Agendado"&&<div className={styles.timeline}>{timelineSteps(gPickup).map(step=><div className={styles.step} data-current={normalizarStatus(step)===gStatus} data-reached={statusReached(gStatus,step,gPickup)} key={step}><i/><span>{stepLabel(step,gPickup)}</span></div>)}</div>}{gBack?.visible&&<div className={styles.deliveryTracking} data-tone={gBack.tone}><div className={styles.deliveryEyebrow}>{gBack.eyebrow}</div><strong>{gBack.title}</strong><p>{gBack.description}</p>{gBack.detail&&<div className={styles.deliveryPayment}>{gBack.detail}</div>}</div>}{order.pixConfirmed===true&&gStatus!=="Cancelado"&&<div className={styles.pixPaid}><CheckCircle2 size={17}/><span><strong>Pix confirmado</strong>{gActive&&<small>Não será necessário pagar na {gPickup?"retirada":"entrega"}.</small>}</span></div>}{gActive&&order.redelivery&&order.trackingKey&&<RedeliveryBox orderId={order.id} trackingKey={order.trackingKey} underIssue={gFailed} help={gFailed} view={order.redelivery as RedeliveryView} total={order.total} paid={isOrderPaid(order as unknown as Record<string,unknown>)} onChange={()=>guestRetry.current()}/>}<details className={styles.details}><summary><span>{order.items.length} {order.items.length===1?"item":"itens"}</span><span className={styles.detailsLink}>Ver detalhes <ChevronRight size={18} aria-hidden="true"/></span></summary><div className={styles.items}>{order.items.map((item,i)=><div key={`${item.name}-${i}`}>{item.quantity}x {item.name}</div>)}</div></details><small className={styles.updated}><RefreshCw size={14} aria-hidden="true"/>{order.trackingKey?(order.lastCheckedAt?`Última atualização às ${new Date(order.lastCheckedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}`:"Aguardando atualização"):"Última informação salva neste aparelho"}</small></article>})}</div></>}
   {!loading&&!error&&!activeStale&&!orders.length&&(currentUser||!guestOrders.length)&&<div className={styles.empty}><div className={styles.emptyIcon} aria-hidden="true"><ShoppingBag size={27} strokeWidth={1.7}/></div><strong>Seu histórico começa no primeiro pedido.</strong><p>Quando você pedir, o acompanhamento aparece aqui.</p><button className={styles.primaryGhost} onClick={closeModal}>Ver cardápio</button></div>}
   {orders.length>0&&<><div className={styles.tabs}><button data-active={tab==="active"} onClick={()=>setTab("active")}>Em andamento <b>{activeOrders.length}</b></button><button data-active={tab==="history"} onClick={()=>setTab("history")}>Histórico <b>{pastOrders.length}</b></button></div></>}
   {!loading&&orders.length>0&&!visible.length&&<div className={styles.tabEmpty}>{tab==="active"?"Nenhum pedido em andamento agora.":"Seu histórico ainda está vazio."}</div>}
   <div className={styles.list}>{visible.map(order=>{const items=getOrderItems(order),pickup=order.tipoEntrega==="pickup",status=normalizarStatus(order.status),steps=timelineSteps(pickup),active=!TERMINAL.has(status),updated=lastStatusTime(order),tracking=deliveryTrackingPresentation(order),summary=publicOrderSummary(order),routeTime=trackingPositionObservedAt(order.deliveryTrackingPositionRevision,orderDateToDate(order.deliveryTrackingLastEventAt)),routeFresh=isPublicRouteFresh(routeTime?.getTime(),activeStale,routeNow),publicState=publicOrderPresentation(sitePublicStage(status,Boolean(order.acceptedAt)),pickup?"pickup":"delivery",routeFresh);const StatusIcon=statusIconFor(status);return <article className={`${styles.card} ${active?styles.activeCard:styles.historyCard}`} key={order.id} data-order-id={order.id}>
    <div className={styles.head}><div><div className={styles.orderId}>Pedido #{String(order.id).slice(-8).toUpperCase()}</div><span className={styles.date}>{formatarData(order.data)}</span></div><span className={styles.total}>{formatHistoricalOrderTotal(order)}</span></div>
    {active&&<div className={styles.publicSummary}><strong>{pickup?"Retirada":"Entrega"}</strong>{summary.address&&<span>{summary.address}</span>}{summary.payment&&<span>Pagamento: {summary.payment}</span>}{order.scheduledLabel&&<span>Agendamento: {String(order.scheduledLabel)}</span>}</div>}
    {!active&&items.length>0&&<div className={styles.historyPreview}>{items.slice(0,2).map((item,index)=>{const product=(item.id?catalogById.get(item.id):undefined)??catalogByName.get(String(item.name??"").trim().toLocaleLowerCase("pt-BR"));return <div className={styles.previewRow} key={index}><span className={styles.thumbnail} aria-hidden="true">{product?.image?<CatalogThumb product={product} alt="" sizes="52px" quality={60}/>:<ShoppingBag size={21}/>}</span><span><strong>{item.name}</strong><small>{item.quantity} {item.quantity===1?"unidade":"unidades"}</small></span></div>})}{items.length>2&&<small>+ {items.length-2} {items.length-2===1?"item":"itens"}</small>}</div>}
    {active&&isPixOrder(order)&&!pixPaid(order)&&pixMomentOf(order)==="entrega"&&<PixLater className={styles.pixLater} orderId={String(order.id)} informed={Boolean(order.pixPaymentInformedAt)} label={pixOnDeliveryLabel(Boolean(pickup))}/>}
    {active&&isPixOrder(order)&&!pixPaid(order)&&<PixOffer anticipated={pixMomentOf(order)==="antecipado"} orderId={String(order.id)} pixKey={typeof order.pixKeySnapshot==="string"?order.pixKeySnapshot:undefined} informed={Boolean(order.pixPaymentInformedAt)} proofUrl={businessWhatsAppUrl(`Oi! Fiz o Pix do pedido #${String(order.id).slice(-8).toUpperCase()}. Vou enviar o comprovante.`)}/>}
    {isPixOrder(order)&&pixPaid(order)&&status!=="Cancelado"&&<div className={styles.pixPaid}><CheckCircle2 size={17}/><span><strong>Pix confirmado</strong>{active&&<small>Não será necessário pagar na {pickup?"retirada":"entrega"}.</small>}</span></div>}
    {tracking.visible&&(!routeFresh&&(tracking.tone==="route"||tracking.tone==="next")?<div className={styles.deliveryTracking} data-tone="route"><strong>Última posição registrada</strong><p>A rota ainda precisa de uma nova atualização. A posição pode ter mudado.</p>{routeTime&&<small>{routeTime.toLocaleString("pt-BR")}</small>}</div>:<div className={styles.deliveryTracking} data-tone={tracking.tone}><div className={styles.deliveryEyebrow}>{tracking.eyebrow}</div><strong>{tracking.title}</strong><p>{tracking.description}</p>{tracking.detail&&<div className={styles.deliveryPayment}>{tracking.detail}</div>}{tracking.tone==="issue"&&<a className={styles.deliveryHelp} href={businessWhatsAppUrl(`Oi! Quero falar sobre a entrega do pedido #${String(order.id).slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</a>}{tracking.totalStops!==null&&<small>Rota com {tracking.totalStops} {tracking.totalStops===1?"parada":"paradas"} físicas.</small>}{!tracking.terminal&&routeTime&&<small>Posição registrada às {routeTime.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small>}</div>)}
    {currentUser&&active&&!activeStale&&(()=>{const view=redeliveryView(order as unknown as Record<string,unknown>);return view?<><RedeliveryBox orderId={String(order.id)} underIssue={tracking.visible&&tracking.tone==="issue"} view={view} address={String(order.endereco??"")} total={Number(order.total)||undefined} paid={isOrderPaid(order as unknown as Record<string,unknown>)}/>{view.state==="waiting"&&process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true"&&<CustomerPushPreference redelivery tone="light" deliveryMode="delivery" key={currentUser.uid+":retentativa:"+order.id} user={currentUser} orderId={String(order.id)}/>}</>:null})()}
    {!(tracking.visible&&tracking.tone==="issue")&&<div className={styles.statusRow}><span className={styles.statusIcon} data-state={active?"active":status==="Cancelado"?"cancelled":"done"} aria-hidden="true"><StatusIcon size={22}/></span><div className={styles.statusCopy}><div className={styles.statusTitle}>{publicState.title}</div>{status === "Cancelado" ? <div className={styles.teamMessage}><span>{cancellationDisplay(order).label}</span><p>{cancellationDisplay(order).text}</p></div> : <div className={styles.statusDesc}>{publicState.description}</div>}{active&&!activeStale&&!tracking.visible&&status!=="Pronto"&&!(status==="Saiu para Entrega"&&!routeFresh)&&<div className={styles.next}>{nextCustomerMessage(status,pickup)}</div>}</div></div>}
    {active&&status!=="Agendado"&&!(tracking.visible&&tracking.tone==="issue")&&<div className={styles.timeline}>{steps.map(step=><div className={styles.step} data-current={normalizarStatus(step)===status} data-reached={statusReached(status,step,pickup)} key={step}><i/><span>{stepLabel(step,pickup)}</span></div>)}</div>}
    {currentUser&&active&&!activeStale&&((pickup&&status!=="Pronto")||(!pickup&&order.tipoEntrega==="delivery"&&status!=="Saiu para Entrega"&&process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true"))&&<CustomerPushPreference tone="light" deliveryMode={pickup?"pickup":"delivery"} key={currentUser.uid+":"+order.id} user={currentUser} orderId={order.id}/>}
    {status==="Agendado"&&!activeStale&&<div className={styles.scheduled}><strong>{order.scheduledFor?`Agendado para ${scheduleHumanLabel(order.scheduledFor)}`:"Agendamento sem data e horário registrados"}</strong><span>{order.scheduledFor?"Você pode reagendar ou cancelar enquanto a produção ainda não começou.":"Toque em Reagendar para escolher o horário, ou cancele o pedido."}</span><div className={styles.scheduleActions}><button type="button" onClick={()=>{setScheduleChoice("");setScheduleTarget(order.id);void getOrderScheduleSlots().then(setScheduleSlots)}}>Reagendar</button><button type="button" disabled={scheduleBusy} onClick={()=>{if(currentUser&&!scheduleBusy)setCancelTarget(order.id)}}>Cancelar agendamento</button></div>{scheduleTarget===order.id&&<div className={styles.reschedule}><div className={styles.slots} role="group" aria-label="Escolha o novo horário">{scheduleSlots.map(slot=><button type="button" key={slot.value} disabled={scheduleBusy||slot.disabled} aria-pressed={scheduleChoice===slot.value} onClick={()=>setScheduleChoice(slot.value)}>{slot.label}</button>)}</div><div className={styles.confirmBar}>{scheduleChoice&&<button type="button" disabled={scheduleBusy} onClick={()=>{const value=scheduleChoice;if(!currentUser)return;setScheduleBusy(true);void rescheduleCustomerOrder({orderId:order.id,userId:currentUser.uid,scheduledFor:value,scheduledLabel:scheduleHumanLabel(value)}).then(()=>{setNotice("Agendamento alterado.");setScheduleTarget(null);setScheduleChoice("")}).catch(error=>setNotice(scheduleFailureNotice(error,"reschedule"))).finally(()=>setScheduleBusy(false))}}>{scheduleBusy?"Enviando…":`Confirmar ${scheduleHumanLabel(scheduleChoice)}`}</button>}<button type="button" onClick={()=>{setScheduleTarget(null);setScheduleChoice("")}}>Fechar</button></div></div>}</div>}
    {active&&status==="Saiu para Entrega"&&!(tracking.visible&&tracking.tone==="issue")&&<BaoHint tone="light" onClick={()=>{closeModal();window.dispatchEvent(new CustomEvent("dfl:assist-open",{detail:{query:"Preciso de ajuda com a entrega"}}))}}>Precisa de ajuda com a entrega?</BaoHint>}
    {active&&seasonal&&<p className={styles.season}>{seasonal}</p>}
    {status==="Cancelado"&&<BaoNote tone="light" action={{label:"Como posso ajudar?",onClick:()=>{closeModal();window.dispatchEvent(new CustomEvent("dfl:assist-open",{detail:{query:"Meu pedido foi cancelado"}}))}}}>Posso ajudar você a achar outra opção ou a consultar a situação do pagamento.</BaoNote>}
    <details className={styles.details} open={modalTarget?.orderId===order.id}><summary><span>{orderUnits(items)===1?"1 item":`${orderUnits(items)} itens`}</span><span className={styles.detailsLink}>Ver detalhes <ChevronRight size={18} aria-hidden="true"/></span></summary><div className={styles.items}>{!active&&<div className={styles.publicSummary}><strong>{pickup?"Retirada":"Entrega"}</strong>{summary.address&&<span>{summary.address}</span>}{summary.payment&&<span>Pagamento: {summary.payment}</span>}{order.scheduledLabel&&<span>Agendamento: {String(order.scheduledLabel)}</span>}</div>}{summary.note&&<div className={styles.publicNote}><strong>Observação do pedido</strong><span>{summary.note}</span></div>}{summary.agreed&&<div className={styles.publicNote}><strong>Seu pedido para a entrega</strong><span>{summary.agreed}</span></div>}<OrderComposition order={order} /></div></details>
    {updated&&<small className={styles.updated}><RefreshCw size={14} aria-hidden="true"/> Última atualização às {updated.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})}</small>}
    {!active&&(repeatTarget?.id===order.id?<div className={styles.repeatConfirm}><strong>Revisar a recompra</strong><span>{repeatPlanDescription(planOrderRepeat(order,products,addons),cartItems.length)}</span><small>Vamos conferir preços e disponibilidade no cardápio atual.</small><div><DflButton variant="secondary" onClick={()=>setRepeatTarget(null)}>Cancelar</DflButton><DflButton variant="primary" onClick={()=>repeat(order)}>Sim, montar carrinho</DflButton></div></div>:<DflButton variant="primary" className={styles.repeat} disabled={!items.length||catalogLoading} onClick={()=>requestRepeat(order)}>{catalogReady?"Pedir novamente":catalogLoading?"Atualizando cardápio…":"Atualizar cardápio"}</DflButton>)}

   </article>})}</div>
   {tab==="history"&&hasMore&&<DflButton variant="secondary" className={styles.loadMore} disabled={historyLoading} onClick={()=>void loadMore()}>{historyLoading?"Carregando…":"Carregar pedidos anteriores"}</DflButton>}
   {cancelTarget&&<div className={styles.cancelBackdrop} onClick={()=>{if(!scheduleBusy)setCancelTarget(null)}}>
     <div className={styles.cancelPanel} role="dialog" aria-modal="true" aria-labelledby="cancel-title" aria-describedby="cancel-desc" onClick={event=>event.stopPropagation()}>
       <span>Confirmar cancelamento</span><h2 id="cancel-title">Cancelar agendamento?</h2>
       <p id="cancel-desc">O pedido agendado será cancelado e a vaga poderá ser liberada. Esta ação não pode ser desfeita.</p>
       <div className={styles.cancelActions}>
         <DflButton variant="secondary" surface="light" disabled={scheduleBusy} onClick={()=>setCancelTarget(null)}>Manter agendamento</DflButton>
         <DflButton variant="danger" surface="light" disabled={scheduleBusy} onClick={()=>{
           if(!currentUser||!cancelTarget)return;
           const id=cancelTarget;
           setScheduleBusy(true);
           void cancelCustomerScheduledOrder({orderId:id,userId:currentUser.uid})
             .then(()=>{setNotice("Agendamento cancelado. A vaga foi liberada.");setCancelTarget(null)})
             .catch(error=>setNotice(scheduleFailureNotice(error,"cancel")))
             .finally(()=>setScheduleBusy(false));
         }}>{scheduleBusy?"Cancelando…":"Sim, cancelar"}</DflButton>
       </div>
     </div>
   </div>}
 </div></ModalBase>}
// DFL-R33-ORDER-REPEAT-INDEX
// DFL-R36-REPEAT-MODIFIERS
