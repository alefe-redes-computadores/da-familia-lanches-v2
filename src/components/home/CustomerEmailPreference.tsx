"use client";
import {useEffect,useState} from "react";
import type {User} from "firebase/auth";
export function CustomerEmailPreference({user}:{user:User}){
 return <EmailPreferenceForOwner key={user.uid} user={user}/>;
}
function EmailPreferenceForOwner({user}:{user:User}){
 const [state,setState]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setState(null);void user.getIdToken().then(token=>fetch("/api/customer/email-preferences",{headers:{authorization:"Bearer "+token},cache:"no-store"})).then(r=>r.json()).then(r=>{if(alive&&r.ok)setState(r.optIn===true);}).catch(()=>{}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false};},[user,retry]);
 async function change(){if(busy||state===null)return;setBusy(true);setMessage("");try{const res=await fetch("/api/customer/email-preferences",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify({optIn:!state})});const data=await res.json();if(!res.ok||!data.ok)throw Error();setState(data.optIn===true);setMessage(data.optIn?"Preferência salva. Ofertas poderão chegar quando o serviço estiver disponível.":"Ofertas por e-mail desativadas.");}catch{setMessage("Não foi possível salvar. Tente novamente.");}finally{setBusy(false);}}
 return <section style={{padding:14,border:"1px solid #c5ad78",borderRadius:12,display:"grid",gap:8}}><strong>Ofertas por e-mail</strong><p>Receba cupons opcionais da Família. Avisos de pedidos são separados. Você pode cancelar quando quiser.</p>{loading?<small role="status">Consultando sua preferência…</small>:state===null?<button type="button" onClick={()=>setRetry(n=>n+1)}>Preferência indisponível · tentar novamente</button>:<button type="button" role="switch" aria-checked={state} disabled={busy||(!user.emailVerified&&!state)} onClick={()=>void change()}>{state?"Ativado · desativar":"Desativado · ativar"}</button>}{message&&<small role="status">{message}</small>}</section>;
}
