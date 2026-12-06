"use client";
import {useEffect} from "react";
import {Gift,LogIn,X} from "lucide-react";
import {useAuthStore} from "@/store/auth.store";
import {useUIStore} from "@/store/ui";
import {captureRetentionIntent,setRetentionIntent,useLinkedReward} from "@/lib/customerEmail/retentionIntent";
import styles from "./CustomerRewardIntent.module.css";
const money=(n:number)=>n.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function CustomerRewardIntent(){
 const user=useAuthStore(s=>s.currentUser),authLoading=useAuthStore(s=>s.loading),openModal=useUIStore(s=>s.openModal);
 const {code,reward,loading,error}=useLinkedReward(user?.uid);
 useEffect(()=>{captureRetentionIntent();window.addEventListener("hashchange",captureRetentionIntent);return()=>window.removeEventListener("hashchange",captureRetentionIntent);},[]);
 if(!code)return null;
 const benefit=reward?(reward.discountType==="percent"?reward.discountValue+"%":money(reward.discountValue)):"";
 return <aside className={styles.banner} aria-label="Benefício pessoal selecionado" data-dfl-reward-intent><Gift size={21} aria-hidden="true"/><div aria-live="polite"><strong>{reward?benefit+" de desconto reservado para você":"Benefício pessoal Da Família"}</strong><span>{authLoading||loading?"Verificando sua conta…":error?"Não foi possível verificar agora. Abra novamente o link para tentar outra vez.":reward?(reward.minOrder>0?"Aplicação automática no checkout a partir de "+money(reward.minOrder)+".":"Seu desconto será aplicado automaticamente no checkout.") :user?"Entre com a conta que recebeu o benefício ou confira sua carteira de recompensas.":"Entre com sua conta para reconhecer seu benefício."}</span></div>{!authLoading&&!user&&<button type="button" className={styles.action} onClick={()=>openModal("login")}><LogIn size={16}/> Entrar</button>}{user&&reward&&<button type="button" className={styles.action} onClick={()=>openModal("rewards")}>Benefícios</button>}<button type="button" className={styles.dismiss} aria-label="Remover benefício da sessão" onClick={()=>setRetentionIntent("")}><X size={18}/></button></aside>;
}
