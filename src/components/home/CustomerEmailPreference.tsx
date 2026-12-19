"use client";
import {useEffect,useState} from "react";
import type {User} from "firebase/auth";
import {Mail} from "lucide-react";
import styles from "./CustomerEmailPreference.module.css";
export function CustomerEmailPreference({user}:{user:User}){
 return <EmailPreferenceForOwner key={user.uid} user={user}/>;
}
function EmailPreferenceForOwner({user}:{user:User}){
 const [state,setState]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setState(null);void user.getIdToken().then(token=>fetch("/api/customer/email-preferences",{headers:{authorization:"Bearer "+token},cache:"no-store"})).then(r=>r.json()).then(r=>{if(alive&&r.ok)setState(r.optIn===true);}).catch(()=>{}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false};},[user,retry]);
 async function change(){if(busy||state===null)return;setBusy(true);setMessage("");try{const res=await fetch("/api/customer/email-preferences",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({optIn:!state})});const data=await res.json();if(!res.ok||!data.ok)throw Error();setState(data.optIn===true);setMessage(data.optIn?"Preferência salva. Ofertas poderão chegar quando o serviço estiver disponível.":"Ofertas por e-mail desativadas.");}catch{setMessage("Não foi possível salvar. Tente novamente.");}finally{setBusy(false);}}
 return <section className={styles.card} data-brand="email" aria-label="Ofertas por e-mail">
  <span className={styles.icon} aria-hidden="true"><Mail size={22}/></span>
  <div className={styles.copy}><strong>Ofertas por e-mail</strong><p>Cupons opcionais da Família. Avisos de pedidos são separados e você pode cancelar quando quiser.</p></div>
  <div className={styles.control}>
   {loading?<small role="status">Consultando…</small>:state===null?<button type="button" className={styles.retry} onClick={()=>setRetry(n=>n+1)}>Indisponível · tentar de novo</button>:<button type="button" role="switch" aria-label="Ofertas por e-mail" aria-checked={state} className={styles.switch} disabled={busy||(!user.emailVerified&&!state)} onClick={()=>void change()}><b>{state?"Ativadas":"Desativadas"}</b><span className={styles.track}><span className={styles.thumb}/></span></button>}
  </div>
  {!loading&&state===false&&!user.emailVerified&&<small className={styles.hint}>Confirme o e-mail da sua conta para ativar.</small>}
  {message&&<small className={styles.message} role="status">{message}</small>}
 </section>;
}
