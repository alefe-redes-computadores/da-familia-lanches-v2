'use client';
/** R34 — manual audit only; no polling, triggers or replay controls. */
import { DflNotice } from "@/components/ui/DflNotice";
import {useState} from 'react';
import {Activity,Search,ShieldCheck} from 'lucide-react';
import {auth} from '@/lib/firebase';
import {communicationState} from '@/lib/messaging/communicationState';
import {R34_EVENTS,r34ValidQuery,type R34AuditData,type R34Event,type R34Source} from '@/lib/messaging/r34AuditPolicy';
import {AdminChoiceSelect} from '@/components/admin/ui/AdminChoiceSelect';
import styles from './R34MessagingAuditCard.module.css';
const types=[['all','Todos os eventos'],['order.created','Pedido cadastrado'],['order.payment_confirmed','Pix confirmado'],['order.production','Em produção'],['order.ready','Pronto'],['order.cancelled','Cancelamento'],['order.redelivery_requested','Nova entrega pedida'],['delivery.redelivery_decided','Nova entrega: resposta da loja'],['order.redelivery_fee_accepted','Nova entrega: taxa aceita'],['delivery.redelivery_fee_settled','Nova entrega: taxa paga'],['delivery.started','Saiu para entrega'],['delivery.next_stop','Próxima parada'],['delivery.position_changed','Posição atualizada'],['delivery.completed','Concluído'],['delivery.failed','Problema na entrega']] as const;
export function R34MessagingAuditCard({context}:{context?:{source:R34Source;orderId:string}}={}){
 const [source,setSource]=useState<R34Source>(context?.source??'site');
 const [orderId,setOrderId]=useState(context?.orderId??'');
 const [eventType,setEventType]=useState<R34Event>('all');
 const [data,setData]=useState<R34AuditData|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const run=async()=>{
  if(busy)return;
  const normalized=source==='manual'&&/^dfl-[A-Za-z0-9-]{12,120}$/.test(orderId.trim())?`entregas:${orderId.trim()}`:orderId.trim();
  const query={source,orderId:normalized,eventType};
  if(!r34ValidQuery(query)){setError('Confira a origem e o identificador. Para pedido manual, use dfl-* ou entregas:dfl-*.');return;}
  setBusy(true);setError('');setData(null);
  const controller=new AbortController(),timer=window.setTimeout(()=>controller.abort(),10000);
  try{
   const user=auth.currentUser;if(!user)throw new Error('Faça login novamente no Admin.');
   const jwt=await user.getIdToken();
   const qs=new URLSearchParams({source,orderId:normalized,eventType}).toString();
   const res=await fetch(`/api/admin/messaging-360-audit?${qs}`,{method:'GET',cache:'no-store',signal:controller.signal,headers:{Authorization:`Bearer ${jwt}`}});
   const body=await res.json().catch(()=>null) as R34AuditData|null;
   if(!res.ok||body?.ok!==true||!Array.isArray(body.records))throw new Error('Auditoria indisponível. Confira a autorização entre Site e Supabase.');
   setData(body);
  }catch(e){setError(e instanceof Error&&e.name==='AbortError'?'Consulta excedeu o tempo; nenhuma mensagem foi processada.':e instanceof Error?e.message:'Falha na auditoria.');}
  finally{window.clearTimeout(timer);setBusy(false);}
 };
 return <section className={styles.root} aria-label="Auditoria da fila WhatsApp">
  <div className={styles.head}><div><span className={styles.eyebrow}><Activity size={13}/> Rastreamento de mensagens</span>
   <h4>Rastreio da fila WhatsApp</h4><p>Confere por pedido os estados registrados, sem disparar ou recuperar mensagens.</p></div><ShieldCheck size={19}/></div>
  <form onSubmit={e=>{e.preventDefault();void run();}} className={styles.form}>
   <div><AdminChoiceSelect label="Origem" value={source} onChange={(v:R34Source)=>{setSource(v);setData(null);}} options={[{value:'site',label:'Site'},{value:'manual',label:'Manual (Entregas)'},{value:'entregas',label:'Entregas (logística)'}]}/></div>
   <div><AdminChoiceSelect label="Evento" value={eventType} onChange={(v:R34Event)=>{setEventType(v);setData(null);}} options={types.map(([value,title])=>({value:value as R34Event,label:title}))}/></div>
   <label className={styles.full}>ID do pedido<input value={orderId} onChange={e=>setOrderId(e.target.value)} placeholder={source==='manual'?'dfl-... ou entregas:dfl-...':'Identificador do pedido'} autoComplete="off" maxLength={140}/></label>
   <button type="submit" disabled={busy}><Search size={15}/>{busy?'Consultando…':'Consultar pedido'}</button>
  </form>
  {error&&<DflNotice tone="error" surface="dark">{error}</DflNotice>}
  {data&&<div className={styles.report} role="status">
   <p className={styles.summary}><b>{data.records.length}</b> {data.records.length===1?"registro encontrado":"registros encontrados"}{data.sampleLimited?' (amostra limitada)':''} · {data.source==='manual'?'Pedido manual':data.source==='site'?'Pedido do Site':'Evento do Entregas'}</p>
   {data.records.length? <div className={styles.rows}>{data.records.map((m,i)=><div className={styles.entry} key={`${m.fingerprint}-${i}`}>
    <div><strong>{m.eventType}</strong><span className={styles.status} data-state={communicationState(m).key}>{communicationState(m).label}</span></div>
    <small>Evento #{m.fingerprint} · {m.createdAt?new Date(m.createdAt).toLocaleString('pt-BR'):'Data indisponível'}</small>
    {m.failureCode&&<small>Motivo registrado: {m.failureCode}</small>}
    {communicationState(m).key==='accepted'&&<small>O serviço aceitou a mensagem; ainda não há prova de envio nem de entrega.</small>}
    {!['delivered','read'].includes(communicationState(m).key)&&<small>Entrega ao cliente: sem comprovação.</small>}
   </div>)}</div>:<p className={styles.empty}>Nenhuma entrada encontrada nesta fila para o filtro escolhido. Confira se o pedido chegou ao Entregas e se o cliente aceitou receber avisos.</p>}
   <p className={styles.foot}>Nenhum telefone, texto ou endereço aparece aqui. “Enviada”, “Entregue” e “Lida” só aparecem com recibo do WhatsApp; sem leitura confirmada não quer dizer que o cliente não leu.</p>
  </div>}
  <small className={styles.footer}>Esta auditoria nunca executa ingest, worker, replay ou WhatsApp.</small>
 </section>;
}
