"use client";
import { withFulfillment } from "@/lib/fulfillment";
import { useCallback,useEffect,useMemo,useState } from "react";
import type { QueryDocumentSnapshot,Unsubscribe } from "firebase/firestore";
import type { User } from "firebase/auth";
import { loadFirestore } from "@/lib/firestoreClient";
import { orderDateToMillis } from "@/lib/orderCompat";
import { IS_HML } from "@/lib/buildInfo";
export type CustomerOrder=Record<string,any>&{id:string};
type State={activeOrders:CustomerOrder[];pastOrders:CustomerOrder[];activeLoading:boolean;historyLoading:boolean;historyReady:boolean;hasMore:boolean;error:string;activeStale:boolean;lastConfirmedAt:number|null};
type Entry={state:State;listeners:Set<(state:State)=>void>;stop?:Unsubscribe;refs:number;cleanupTimer?:ReturnType<typeof setTimeout>;cursor?:QueryDocumentSnapshot;historyRequest?:Promise<void>;historyRefreshPending?:boolean;activeInitialized:boolean;generation:number};
// Contingência SÓ de homologação (IS_HML): sem índice composto, consulta limitada só por userId (índice automático) e filtra/ordena no cliente.
// Em produção nada muda: o erro segue visível. O teto evita leitura sem limite em históricos grandes; a correção definitiva é publicar os índices de firestore.indexes.json.
const FALLBACK_LIMIT=200,fallbackUids=new Set<string>(),isMissingIndex=(r:unknown)=>IS_HML&&(r as {code?:string})?.code==="failed-precondition";
const errorCode=(r:unknown)=>IS_HML&&(r as {code?:string})?.code?` (código ${(r as {code:string}).code})`:"";
const entries=new Map<string,Entry>(),LISTENER_GRACE_MS=90_000,HISTORY_PAGE_SIZE=12;
const ACTIVE_STATUSES=["Agendado","Pendente","Em Produção","Pronto","Saiu para Entrega"],TERMINAL_STATUSES=["Finalizado","Cancelado","Entregue"];
const newestFirst=(a:CustomerOrder,b:CustomerOrder)=>orderDateToMillis(b.data??b.createdAt??b.statusUpdatedAt)-orderDateToMillis(a.data??a.createdAt??a.statusUpdatedAt);
const fresh=():Entry=>({state:{activeOrders:[],pastOrders:[],activeLoading:true,historyLoading:false,historyReady:false,hasMore:true,error:"",activeStale:true,lastConfirmedAt:null},listeners:new Set(),refs:0,activeInitialized:false,generation:0});
function entry(uid:string){const old=entries.get(uid);if(old)return old;const made=fresh();entries.set(uid,made);return made}
function emit(current:Entry){current.listeners.forEach(listener=>listener(current.state))}
async function loadHistory(uid:string,current:Entry,reset=false){
 if(current.historyRequest){if(reset)current.historyRefreshPending=true;return current.historyRequest;}if(!reset&&current.state.historyReady&&!current.state.hasMore)return;
 current.state={...current.state,historyLoading:true,error:""};emit(current);
 current.historyRequest=(async()=>{try{
  const {fs,db}=await loadFirestore();const {collection,getDocs,limit,orderBy,query,startAfter,where}=fs;
  const fallback=fallbackUids.has(uid);
  const filters=[where("userId","==",uid),where("status","in",TERMINAL_STATUSES),orderBy("data","desc"),limit(HISTORY_PAGE_SIZE)] as const;
  const request=fallback?query(collection(db,"Pedidos"),where("userId","==",uid),limit(FALLBACK_LIMIT)):reset||!current.cursor?query(collection(db,"Pedidos"),...filters):query(collection(db,"Pedidos"),...filters,startAfter(current.cursor));
  let snapshot;try{snapshot=await getDocs(request)}catch(reason){if(!fallback&&isMissingIndex(reason)){fallbackUids.add(uid);snapshot=await getDocs(query(collection(db,"Pedidos"),where("userId","==",uid),limit(FALLBACK_LIMIT)))}else throw reason}if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error("HISTORY_NOT_CONFIRMED");
  const usingFallback=fallbackUids.has(uid);
  const page=snapshot.docs.map(document=>withFulfillment({id:document.id,...document.data()} as CustomerOrder)).filter(order=>!usingFallback||TERMINAL_STATUSES.includes(String(order.status)));
  // Atualizar a primeira página não descarta páginas antigas já confirmadas.
  const knownIds=new Set(current.state.pastOrders.map(order=>order.id));
  const preserveCursor=reset&&Boolean(current.cursor)&&current.state.pastOrders.length>=HISTORY_PAGE_SIZE&&page.some(order=>knownIds.has(order.id));
  const merged=new Map(current.state.pastOrders.map(order=>[order.id,order]));page.forEach(order=>merged.set(order.id,order));
  if(!preserveCursor)current.cursor=snapshot.docs[snapshot.docs.length-1];current.state={...current.state,pastOrders:[...merged.values()].sort(newestFirst),historyLoading:false,historyReady:true,hasMore:usingFallback?false:preserveCursor?current.state.hasMore:snapshot.size===HISTORY_PAGE_SIZE};
 }catch(reason){console.error(reason);current.state={...current.state,historyLoading:false,historyReady:true,error:`Não foi possível carregar seu histórico agora.${errorCode(reason)}`}}
 finally{current.historyRequest=undefined;emit(current);if(current.historyRefreshPending){current.historyRefreshPending=false;void loadHistory(uid,current,true)}}})();return current.historyRequest;
}
function start(uid:string,current:Entry){
 if(current.stop)return;
 const generation=++current.generation;
 current.state={...current.state,activeStale:true};
 const failed=(reason:unknown)=>{if(generation!==current.generation)return;console.error(reason);current.stop=undefined;current.state={...current.state,activeLoading:false,activeStale:true,error:`Não foi possível acompanhar seus pedidos agora.${errorCode(reason)}`};emit(current)};
 const onFail=(reason:unknown)=>{if(generation!==current.generation)return;if(!fallbackUids.has(uid)&&isMissingIndex(reason)){fallbackUids.add(uid);const previous=current.stop;current.stop=undefined;previous?.();start(uid,current);return}failed(reason)};
 // O SDK do Firestore carrega sob demanda; "stop" já existe para o ciclo de vida do ouvinte.
 let realStop:Unsubscribe|undefined,cancelled=false;
 current.stop=()=>{cancelled=true;realStop?.()};
 loadFirestore().then(({fs,db})=>{
 if(cancelled)return;
 const {collection,limit,onSnapshot,orderBy,query,where}=fs;
 const usingFallback=fallbackUids.has(uid);
 const activeQuery=usingFallback?query(collection(db,"Pedidos"),where("userId","==",uid),limit(FALLBACK_LIMIT)):query(collection(db,"Pedidos"),where("userId","==",uid),where("status","in",ACTIVE_STATUSES),orderBy("data","desc"));
 realStop=onSnapshot(activeQuery,{includeMetadataChanges:true},snapshot=>{
  if(generation!==current.generation)return;
  if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites){current.state={...current.state,activeStale:true,activeLoading:false};emit(current);return;}
  const next=snapshot.docs.map(document=>withFulfillment({id:document.id,...document.data()} as CustomerOrder)).filter(order=>!usingFallback||ACTIVE_STATUSES.includes(String(order.status))).sort(newestFirst);
  const ids=new Set(next.map(order=>order.id));
  const refresh=current.activeInitialized&&current.state.activeOrders.some(order=>!ids.has(order.id));current.activeInitialized=true;
  current.state={...current.state,activeOrders:next,activeLoading:false,activeStale:false,lastConfirmedAt:Date.now(),error:""};emit(current);
  if(refresh){
   if(current.state.historyReady)void loadHistory(uid,current,true);
   if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("dfl:customer-order-terminal",{detail:{uid}}));
  }
 },onFail);
 },onFail);
}
function subscribe(uid:string,listener:(state:State)=>void){const current=entry(uid);if(current.cleanupTimer)clearTimeout(current.cleanupTimer);current.cleanupTimer=undefined;current.listeners.add(listener);current.refs++;start(uid,current);listener(current.state);return()=>{current.listeners.delete(listener);current.refs=Math.max(0,current.refs-1);if(current.refs)return;current.cleanupTimer=setTimeout(()=>{if(current.refs)return;current.generation++;current.stop?.();current.stop=undefined;current.cleanupTimer=undefined},LISTENER_GRACE_MS)}}
const EMPTY:State={activeOrders:[],pastOrders:[],activeLoading:false,historyLoading:false,historyReady:true,hasMore:false,error:"",activeStale:false,lastConfirmedAt:null};
export function useCustomerOrders(user:User|null|undefined){
 const uid=user?.uid??"";
 const[owned,setOwned]=useState<{uid:string;value:State}>(()=>({uid,value:uid?entry(uid).state:EMPTY}));
 const state=owned.uid===uid?owned.value:uid?fresh().state:EMPTY;
 useEffect(()=>{if(!uid){setOwned({uid:"",value:EMPTY});return}const current=entry(uid);const publish=(value:State)=>setOwned({uid,value});publish(current.state);return subscribe(uid,publish)},[uid]);
 const loadMore=useCallback(async()=>{if(user)await loadHistory(user.uid,entry(user.uid))},[user?.uid]);
 const retry=useCallback(()=>{if(!uid)return;const current=entry(uid);current.generation++;current.stop?.();current.stop=undefined;current.state={...current.state,activeStale:true,activeLoading:!current.activeInitialized};emit(current);start(uid,current);if(current.state.historyReady)void loadHistory(uid,current,true)},[uid]);
 const pastOrders=useMemo(()=>{const activeIds=new Set(state.activeOrders.map(order=>order.id));return state.pastOrders.filter(order=>!activeIds.has(order.id))},[state.activeOrders,state.pastOrders]);
 const orders=useMemo(()=>[...state.activeOrders,...pastOrders].sort(newestFirst),[state.activeOrders,pastOrders]);
 return{...state,pastOrders,orders,loading:state.activeLoading,loadMore,retry};
}
