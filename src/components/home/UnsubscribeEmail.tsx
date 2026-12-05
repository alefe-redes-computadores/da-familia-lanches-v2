"use client";
import {useState} from "react";
import Link from "next/link";
import styles from "@/app/legal.module.css";
export function UnsubscribeEmail({token}:{token:string}){const [state,setState]=useState("idle");return <article className={styles.page}><div><h1>Preferências de e-mail</h1><p>Cancelar ofertas não interfere nos avisos dos seus pedidos.</p>{state==="done"?<p role="status">Recebimento de ofertas cancelado.</p>:<button disabled={!token||state==="busy"} type="button" onClick={async()=>{setState("busy");try{const r=await fetch("/api/customer/email-preferences",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({token})});const b=await r.json();setState(b.ok?"done":"error");}catch{setState("error");}}}>Cancelar ofertas por e-mail</button>}{state==="error"&&<p role="alert">Link inválido ou serviço indisponível. Você também pode alterar sua preferência na sua conta.</p>}<p><Link href="/">Voltar ao cardápio</Link></p></div></article>;}
