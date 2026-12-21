"use client";
import { useEffect,useState } from "react";
import { IS_HML,buildLabel } from "@/lib/buildInfo";
import Link from "next/link";
import { Smartphone, RefreshCw, ShieldCheck } from "lucide-react";
import { isCustomerNative } from "@/lib/customerPwaRuntime";
import { CustomerPwaInvite } from "./CustomerPwaInvite";
import { AndroidUpdatesCenter } from "@/components/updates/AndroidUpdatesCenter";
import { PageTopbar } from "@/components/layout/PageTopbar";
import styles from "./CustomerAppCenter.module.css";
export function CustomerAppCenter(){
 const [native,setNative]=useState(false);
 useEffect(()=>{setNative(isCustomerNative());},[]);
 return <section className={styles.page}><div className={styles.content}><PageTopbar title="Sobre o aplicativo" tone="dark" /><header><Smartphone size={26}/><span>DA FAMÍLIA NO SEU CELULAR</span><h1>Sobre o aplicativo</h1><p>Seu cardápio sempre à mão, sem precisar da Play Store.</p></header><CustomerPwaInvite permanent/><article><RefreshCw size={23}/><div><h2>Atualizações do Site</h2><p>O cardápio recebe a versão publicada automaticamente. Reabra o aplicativo ou atualize a página para consultar as novidades.</p><button type="button" onClick={()=>window.location.reload()}>Atualizar página</button></div></article><article><ShieldCheck size={23}/><div><h2>Segurança e privacidade</h2><p>Os pedidos continuam protegidos. Nenhuma notificação é ativada sem sua autorização.</p><Link href="/privacidade">Política de privacidade</Link></div></article><article><Smartphone size={23}/><div><h2>Versão</h2><p>{buildLabel()}{IS_HML?" · ambiente de homologação com dados fictícios":""}</p></div></article>{native&&<details><summary>Atualizações Android</summary><AndroidUpdatesCenter app="cliente"/></details>}</div></section>;
}
