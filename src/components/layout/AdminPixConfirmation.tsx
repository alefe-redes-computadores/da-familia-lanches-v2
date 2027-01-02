"use client";
import {pixMomentOf,pixOnDeliveryLabel} from '@/lib/pixMoment';
import {pixMomentRefusal} from '@/lib/pixMomentChange';
import {isAdminEmail} from '@/lib/adminAuthorization';
import {IS_HML} from '@/lib/buildInfo';
import {fulfillmentOf} from '@/lib/fulfillment';
import { DflNotice } from "@/components/ui/DflNotice";
import { DflContextAction } from "@/components/ui/DflButton";
import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,Clock3,CopyCheck,ReceiptText,Wallet,LoaderCircle,Repeat} from 'lucide-react';
import {useAuthStore} from '@/store/auth.store';
import {haptic} from '@/lib/haptics';
import {isPixOrder,pixPaid,validPixCopyAt} from '@/lib/integration/pixCustomerPolicy';
import styles from './OrderCard.module.css';
const rolloutChecks=new Map<string,{at:number;result:Promise<'enabled'|'off'|'unavailable'>}>();
function pixRollout(user:{uid:string;getIdToken:()=>Promise<string>}){const previous=rolloutChecks.get(user.uid);if(previous&&Date.now()-previous.at<30000)return previous.result;const result=user.getIdToken().then(token=>fetch('/api/admin/orders/confirm-pix',{headers:{Authorization:'Bearer '+token},cache:'no-store'})).then(async r=>{if(!r.ok)return 'unavailable' as const;return (await r.json()).enabled===true?'enabled' as const:'off' as const;}).catch(()=> 'unavailable' as const);rolloutChecks.set(user.uid,{at:Date.now(),result});return result;}
export function AdminPixConfirmation({order,detailed=false,blocking=false}:{order:Record<string,unknown>;detailed?:boolean;blocking?:boolean}){
 const user=useAuthStore(s=>s.currentUser);
 const [confirmed,setConfirmed]=useState(false),[armed,setArmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 const [availability,setAvailability]=useState<'checking'|'enabled'|'off'|'unavailable'>('checking');
 const [retry,setRetry]=useState(0);
 const eligible=isPixOrder(order),persistedPaid=pixPaid(order);
 const enabled=availability==='enabled';
 // Conferir e trocar o Pix: acesso permanente; na homologação, também a conta de teste liberada. O servidor decide.
 const owner=isAdminEmail(user?.email)||IS_HML;
 useEffect(()=>{let alive=true;setAvailability('checking');if(user&&owner&&eligible&&!persistedPaid){void pixRollout(user).then(value=>{if(alive)setAvailability(value)});}else if(!user)setAvailability('unavailable');return()=>{alive=false;};},[user,owner,order.id,eligible,persistedPaid,retry]);
 useEffect(()=>{setConfirmed(false);setArmed(false);setError('');},[order.id]);
 const paid=pixPaid(order)||confirmed,amount=Math.round(Number(order.total)*100),copied=validPixCopyAt(order.pixKeyCopiedAt)?order.pixKeyCopiedAt:null;
 const informed=!paid&&validPixCopyAt(order.pixPaymentInformedAt);
 const [proofMarked,setProofMarked]=useState('');
 useEffect(()=>{setProofMarked('');},[order.id]);
 const proofAt=validPixCopyAt(order.pixProofReceivedAt)?String(order.pixProofReceivedAt):proofMarked;
 const [swap,setSwap]=useState(false);
 useEffect(()=>{setSwap(false);},[order.id,order.pixMoment]);
 const moment=pixMomentOf(order),pickup=fulfillmentOf(order.tipoEntrega)==='pickup',target=moment==='entrega'?'antecipado' as const:'entrega' as const;
 const targetLabel=target==='antecipado'?'Pix antecipado':pixOnDeliveryLabel(pickup);
 const canSwap=detailed&&!paid&&owner&&!pixMomentRefusal(order as unknown as Record<string,unknown>,target);
 const change=async()=>{if(lock.current||!user)return;lock.current=true;setBusy(true);setError('');
 try{const token=await user.getIdToken();const response=await fetch('/api/admin/orders/pix-moment',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({orderId:order.id,from:moment,to:target}),cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok||data.ok!==true)throw Error(data.error||'Não foi possível trocar agora.');setSwap(false);haptic('success');}catch(e){setError(e instanceof Error?e.message:'Não foi possível trocar agora.');}finally{lock.current=false;setBusy(false);}};
 if(!eligible)return null;
 const registerProof=async()=>{if(lock.current||!user)return;lock.current=true;setBusy(true);setError('');
 try{const token=await user.getIdToken();const response=await fetch('/api/admin/orders/pix-proof',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({orderId:order.id}),cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok||data.ok!==true)throw Error(data.error||'Não foi possível registrar agora.');setProofMarked(data.pixProofReceivedAt);haptic('success');}
 catch(e){setError(e instanceof Error?e.message:'Não foi possível registrar agora.');}finally{lock.current=false;setBusy(false);}};
 const save=async()=>{if(lock.current||!enabled||!user||!Number.isSafeInteger(amount)||amount<=0)return;lock.current=true;setBusy(true);setError('');
 try{const token=await user.getIdToken();const response=await fetch('/api/admin/orders/confirm-pix',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({orderId:order.id,amountCents:amount,notifyCustomer:true}),cache:'no-store'});const data=await response.json();if(!response.ok||data.ok!==true)throw Error(data.error||'Não foi possível confirmar.');setConfirmed(true);setArmed(false);haptic('success');}catch(e){setError(e instanceof Error?e.message:'Falha de confirmação.');}finally{lock.current=false;setBusy(false);}};
 return <section aria-label="Conferência Pix" className={styles.pixConfirmation} onClick={e=>e.stopPropagation()}>
  {/* No cartão fechado o cabeçalho já diz "Cobrar na entrega"; a linha só aparece quando há algo novo a saber. */}
  {(detailed||paid||(!proofAt&&(informed||(moment==='antecipado'&&!blocking))))&&<div className={styles.pixConfirmationStatus} data-paid={paid}>{paid?<CheckCircle2 size={16}/>:<Clock3 size={16}/>} {paid?'Pix confirmado · não cobrar':informed?(blocking?'Cliente avisou que pagou · confira para liberar':'Cliente avisou que pagou · confira'):blocking?'Pix antecipado · confirme para liberar':moment==='antecipado'?'Pix antecipado · aguardando confirmação':pixOnDeliveryLabel(pickup)+' · receber pelo QR Code'}</div>}
  {copied&&(detailed||!informed)&&<div className={styles.pixConfirmationCopy}><CopyCheck size={15}/><span>Chave copiada pelo cliente · {new Date(copied).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}. Copiar não comprova pagamento.</span></div>}
  {!paid&&proofAt&&<div className={styles.pixConfirmationCopy}><ReceiptText size={15}/><span>Comprovante recebido · {new Date(proofAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}. Falta conferir o crédito na conta.</span></div>}
  {!paid&&!proofAt&&detailed&&user&&isAdminEmail(user.email)&&<button type="button" disabled={busy} onClick={()=>void registerProof()}><ReceiptText size={15}/> Registrar comprovante recebido</button>}
  {!paid&&user&&!owner&&<small role="status">Só o responsável pela loja confere ou troca o Pix. Esta conta não tem essa permissão.</small>}
  {!paid&&!enabled&&(owner||!user)&&<><small role="status">{availability==='checking'?'Verificando disponibilidade da confirmação Pix…':availability==='off'?'Confirmação Pix temporariamente desativada.':'Não foi possível verificar a disponibilidade. O pagamento continua pendente.'}</small>{availability==='unavailable'&&<button type="button" onClick={()=>{if(user)rolloutChecks.delete(user.uid);setRetry(n=>n+1);}}>Tentar novamente</button>}</>}
  {!paid&&enabled&&(!armed?<DflContextAction icon={Wallet} disabled={!user||!Number.isSafeInteger(amount)||amount<=0} onClick={()=>{setArmed(true);haptic('step');}}>Conferir Pix</DflContextAction>:<><small>Confirme somente após verificar o crédito de {(amount/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} na conta.</small><small>O aviso segue a autorização de WhatsApp registrada no pedido.</small><button type="button" disabled={busy} onClick={()=>void save()}>{busy?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>} {busy?'Confirmando…':'Confirmar recebimento'}</button><button type="button" disabled={busy} onClick={()=>setArmed(false)}>Cancelar</button></>)}
  {canSwap&&(!swap?<button type="button" disabled={busy} onClick={()=>{setSwap(true);setArmed(false);setError('');}}><Repeat size={15}/> Trocar para {targetLabel}</button>:<><small>O cliente pediu a troca? {target==='antecipado'?`O pedido só ${pickup?'será entregue':'sai'} com o Pix confirmado. Envie a chave ao cliente.`:'O pedido sai com o Pix a receber.'} O valor não muda.</small><button type="button" disabled={busy} onClick={()=>void change()}>{busy?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>} {busy?'Trocando…':'Confirmar troca'}</button><button type="button" disabled={busy} onClick={()=>setSwap(false)}>Cancelar</button></>)}
  {error&&<DflNotice surface="dark" tone="error">{error}</DflNotice>}
 </section>;
}
