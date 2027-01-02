"use client";
import { customerPaymentLine } from "@/lib/pixMoment";
import {useEffect,useRef,useState} from "react";
import {DflButton} from "@/components/ui/DflButton";
import type {User} from "firebase/auth";
import {auth} from "@/lib/firebase";
import {readGuestOrders,type GuestOrderMemory} from "@/lib/guestContinuity";
import {publicOrderPresentation,sitePublicStage} from "@/lib/publicOrderProjection";
import {normalizarStatus} from "@/lib/orderUtils";
import {Link2,RefreshCw} from "lucide-react";
import styles from "./LinkedGuestOrders.module.css";
import { DflNotice } from "@/components/ui/DflNotice";
type Linked={id:string;status:string;accepted?:boolean;total:number|null;createdAt:number|null;updatedAt:number|null;deliveryMode:"delivery"|"pickup"|null;scheduledLabel:string|null;method:string|null;pixMoment?:string|null;pixConfirmed:boolean;items:{name:string;quantity:number}[];itemLines:number};
const idOk=(id:string)=>/^site_[a-f0-9]{40}$/.test(id);
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function LinkedGuestOrders({user}:{user:User}){
 const [open,setOpen]=useState(false),[items,setItems]=useState<Linked[]>([]),[local,setLocal]=useState<GuestOrderMemory[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[cursor,setCursor]=useState<string|null>(null),[missing,setMissing]=useState(0),[confirm,setConfirm]=useState<string|null>(null);
 const alive=useRef(true),request=useRef<AbortController|null>(null),lock=useRef(false),loadedRef=useRef(false),pagesLoaded=useRef(1);
 const current=()=>alive.current&&auth.currentUser?.uid===user.uid;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current?.abort()}},[]);
 const run=async(method:"GET"|"POST",next:string|null=null,order?:GuestOrderMemory)=>{
  if(lock.current||!current())return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  const controller=new AbortController();request.current=controller;
  const timer=window.setTimeout(()=>controller.abort(),10000);
  try{
   const token=await user.getIdToken();if(!current())return;
   const response=await fetch("/api/customer/guest-order-claims"+(next?"?cursor="+encodeURIComponent(next):""),{method,headers:{Authorization:"Bearer "+token,...(method==="POST"?{"Content-Type":"application/json"}:{})},...(method==="POST"&&order?{body:JSON.stringify({orderId:order.id,trackingKey:order.trackingKey,confirmOwnOrder:true})}:{}),cache:"no-store",signal:controller.signal});
   const data=await response.json();if(!current())return;
   if(!response.ok||data.ok!==true)throw Error("NOT_CONFIRMED");
   if(method==="POST"){
    if(!data.order||data.order.id!==order?.id)throw Error("NOT_CONFIRMED");
    setItems(old=>[...new Map([...old,data.order as Linked].map(o=>[o.id,o])).values()]);
    setConfirm(null);setNotice("Vínculo de consulta confirmado. O pedido original permanece intacto.");
   }else{
    if(!Array.isArray(data.items))throw Error("NOT_CONFIRMED");
    let pageItems=data.items as Linked[],nextCursor=typeof data.nextCursor==="string"&&idOk(data.nextCursor)?data.nextCursor:null,unavailable=Number.isSafeInteger(data.unavailableCount)?data.unavailableCount:0;
    // Refresh the same window of pages that the customer explicitly opened.
    const seen=new Set<string>();let count=1;
    while(!next&&count<pagesLoaded.current&&nextCursor){
     if(seen.has(nextCursor))throw Error("CURSOR_LOOP");seen.add(nextCursor);
     const r=await fetch("/api/customer/guest-order-claims?cursor="+encodeURIComponent(nextCursor),{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});const v=await r.json();
     if(!current())return;if(!r.ok||v.ok!==true||!Array.isArray(v.items))throw Error("NOT_CONFIRMED");
     pageItems.push(...v.items);unavailable+=Number.isSafeInteger(v.unavailableCount)?v.unavailableCount:0;nextCursor=typeof v.nextCursor==="string"&&idOk(v.nextCursor)?v.nextCursor:null;count++;
    }
    setItems(old=>[...new Map([...(next?old:[]),...pageItems].map(o=>[o.id,o])).values()]);
    setCursor(nextCursor);setMissing(old=>(next?old:0)+unavailable);pagesLoaded.current=next?pagesLoaded.current+1:count;setLoaded(true);loadedRef.current=true;
   }
  }catch{if(current())setError(method==="POST"?"Não foi possível confirmar o vínculo. Confira se o pedido é seu; uma tentativa repetida não duplica o vínculo.":"Não foi possível atualizar os pedidos vinculados. Os dados anteriores foram mantidos.")}
  finally{window.clearTimeout(timer);lock.current=false;if(current())setBusy(false)}
 };
 const onToggle=(value:boolean)=>{setOpen(value);if(value){setLocal(readGuestOrders().filter(o=>idOk(o.id)&&typeof o.trackingKey==="string"&&/^[A-Za-z0-9_-]{16,80}$/.test(o.trackingKey)));if(!loadedRef.current)void run("GET")}};
 const candidates=local.filter(o=>!items.some(i=>i.id===o.id));
 const sorted=[...items].sort((a,b)=>(b.createdAt??0)-(a.createdAt??0));
 return <details className={styles.root} onToggle={e=>onToggle(e.currentTarget.open)}>
  <summary><Link2 size={18} aria-hidden="true"/> Pedidos de convidado vinculados</summary>
  {open&&<div className={styles.content}>
   <p>Consulte compras feitas como convidado em outros aparelhos depois de vinculá-las à sua conta. O vínculo é somente de consulta: não altera o pedido, fidelidade, pagamento ou mensagens.</p>
   <DflButton variant="secondary" disabled={busy} onClick={()=>void run("GET")}><RefreshCw size={16} aria-hidden="true"/>{busy?"Consultando…":"Atualizar pedidos vinculados"}</DflButton>
   {error&&<DflNotice tone="error">{error}</DflNotice>}{notice&&<DflNotice tone="info">{notice}</DflNotice>}
   {loaded&&!items.length&&!missing&&<p>Nenhum pedido vinculado nesta conta.</p>}
   {missing>0&&<p role="status">{missing} {missing===1?"registro indisponível":"registros indisponíveis"}. Atualize para consultar novamente.</p>}
   {sorted.map(order=>{const stage=order.status==="unknown"?"unknown":sitePublicStage(normalizarStatus(order.status),order.accepted===true);const view=publicOrderPresentation(stage,order.deliveryMode==="pickup"?"pickup":"delivery",false);return <article key={order.id}><header><strong>#{order.id.slice(-8).toUpperCase()}</strong><b>{order.total===null?"Valor não informado":money(order.total)}</b></header><small>{order.createdAt?new Date(order.createdAt).toLocaleDateString("pt-BR"):"Data não informada"} · {order.deliveryMode==="pickup"?"Retirada":order.deliveryMode==="delivery"?"Entrega":"Modalidade não informada"}</small><strong>{view.title}</strong>{order.scheduledLabel&&<span>Agendamento: {order.scheduledLabel}</span>}{view.title&&order.status!=="Cancelado"&&customerPaymentLine(order.method,order.pixMoment,order.pixConfirmed,order.deliveryMode==="pickup")&&<span>{customerPaymentLine(order.method,order.pixMoment,order.pixConfirmed,order.deliveryMode==="pickup")}</span>}{order.updatedAt&&<small>Última atualização do pedido: {new Date(order.updatedAt).toLocaleString("pt-BR")}</small>}<details><summary>{order.itemLines} {order.itemLines===1?"item":"itens"}</summary>{order.items.map((item,i)=><span key={i}>{item.quantity}× {item.name}</span>)}{order.itemLines>order.items.length&&<small>Exibindo os primeiros {order.items.length} itens.</small>}</details></article>})}
   {cursor&&<DflButton variant="secondary" disabled={busy} onClick={()=>void run("GET",cursor)}>Carregar mais pedidos vinculados</DflButton>}
   {candidates.length>0&&<section><strong>Vincular compra deste aparelho</strong><p>Selecione apenas um pedido feito por você. Nenhum pedido é vinculado automaticamente ao entrar.</p>{candidates.map(order=><div key={order.id} className={styles.candidate}><span>#{order.id.slice(-8).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString("pt-BR")}</span>{confirm===order.id?<><small>Confirma que este pedido é seu e deseja consultá-lo por esta conta?</small><DflButton variant="primary" disabled={busy} onClick={()=>void run("POST",null,order)}>Confirmar vínculo</DflButton><DflButton variant="secondary" disabled={busy} onClick={()=>setConfirm(null)}>Cancelar</DflButton></>:<DflButton variant="secondary" disabled={busy} onClick={()=>setConfirm(order.id)}>Vincular este pedido</DflButton>}</div>)}</section>}
  </div>}
 </details>
}
