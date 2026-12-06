"use client";
import {useEffect,useRef,useState} from 'react';
import {CheckCircle2,Clock3,CopyCheck,Wallet,LoaderCircle} from 'lucide-react';
import {useAuthStore} from '@/store/auth.store';
import {haptic} from '@/lib/haptics';
import {isPixOrder,pixPaid,validPixCopyAt} from '@/lib/integration/pixCustomerPolicy';
import styles from './OrderCard.module.css';
export function AdminPixConfirmation({order}:{order:Record<string,unknown>}){
 const user=useAuthStore(s=>s.currentUser);
 const [confirmed,setConfirmed]=useState(false),[armed,setArmed]=useState(false),[notify,setNotify]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false);
 useEffect(()=>{setConfirmed(false);setArmed(false);setError('');},[order.id]);
 const paid=pixPaid(order)||confirmed,amount=Math.round(Number(order.total)*100),copied=validPixCopyAt(order.pixKeyCopiedAt)?order.pixKeyCopiedAt:null;
 if(!isPixOrder(order))return null;
 const save=async()=>{if(lock.current||!user||!Number.isSafeInteger(amount)||amount<=0)return;lock.current=true;setBusy(true);setError('');
 try{const token=await user.getIdToken();const response=await fetch('/api/admin/orders/confirm-pix',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({orderId:order.id,amountCents:amount,notifyCustomer:notify}),cache:'no-store'});const data=await response.json();if(!response.ok||data.ok!==true)throw Error(data.error||'Não foi possível confirmar.');setConfirmed(true);setArmed(false);haptic('success');}catch(e){setError(e instanceof Error?e.message:'Falha de confirmação.');}finally{lock.current=false;setBusy(false);}};
 return <section aria-label="Conferência Pix" className={styles.pixConfirmation} onClick={e=>e.stopPropagation()}>
  <div className={styles.pixConfirmationStatus} data-paid={paid}>{paid?<CheckCircle2 size={16}/>:<Clock3 size={16}/>} {paid?'Pix confirmado · não cobrar':'Pix aguardando conferência'}</div>
  {copied&&<div className={styles.pixConfirmationCopy}><CopyCheck size={15}/><span>Chave copiada pelo cliente · {new Date(copied).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}. Copiar não comprova pagamento.</span></div>}
  {!paid&&(!armed?<button type="button" disabled={!user||!Number.isSafeInteger(amount)||amount<=0} onClick={()=>{setArmed(true);haptic('step');}}><Wallet size={15}/> Conferir Pix</button>:<><small>Confirme somente após verificar o crédito de {(amount/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})} na conta.</small><label><input type="checkbox" checked={notify} disabled={busy} onChange={e=>setNotify(e.target.checked)}/> Avisar cliente, se autorizado</label><button type="button" disabled={busy} onClick={()=>void save()}>{busy?<LoaderCircle size={15}/>:<CheckCircle2 size={15}/>} {busy?'Confirmando…':'Confirmar recebimento'}</button><button type="button" disabled={busy} onClick={()=>setArmed(false)}>Cancelar</button></>)}
  {error&&<p role="alert" className={styles.pixConfirmationError}>{error}</p>}
 </section>;
}
