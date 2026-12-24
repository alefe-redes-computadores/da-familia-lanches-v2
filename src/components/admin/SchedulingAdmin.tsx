"use client";
import { AdminNumberField } from "@/components/admin/ui/AdminNumberField";
import { useEffect,useMemo,useRef,useState } from "react";
import { CalendarCheck, ChevronDown, Clock3, Save } from "lucide-react";
import { DEFAULT_SCHEDULING_CONFIG,getSchedulingConfig,saveSchedulingConfig,type SchedulingConfig } from "@/lib/schedulingConfig";
import { useAdminStoreSettings } from "@/hooks/useAdminStoreSettings";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminPills, AdminSection, AdminSummary } from "@/components/admin/ui/AdminSection";
import styles from "./SchedulingAdmin.module.css";
import { haptic } from "@/lib/haptics";
const hhmm=(m:number)=>`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
const mins=(t:string)=>{const[h,m]=t.split(":").map(Number);return h*60+m};
const inside=(t:string,a:string,b:string)=>{const x=mins(t),o=mins(a),c=mins(b);return c>=o?(x>=o&&x<=c):(x>=o||x<=c)};
const pulse = (ok = false) =>
  haptic(ok ? "success" : "step");
export function SchedulingAdmin(){
 const[c,setC]=useState<SchedulingConfig>(DEFAULT_SCHEDULING_CONFIG),[busy,setBusy]=useState(false),[msg,setMsg]=useState(""),[showAll,setShowAll]=useState(false);
 const savedRef=useRef(JSON.stringify(DEFAULT_SCHEDULING_CONFIG));
 const { settings: store } = useAdminStoreSettings();
 useEffect(()=>{void getSchedulingConfig().then(value=>{savedRef.current=JSON.stringify(value);setC(value)}).catch(()=>setMsg("Não foi possível carregar os agendamentos."));},[]);
 useEffect(()=>{if(!msg)return;const id=window.setTimeout(()=>setMsg(""),3200);return()=>window.clearTimeout(id)},[msg]);
 const times=useMemo(()=>{const a:string[]=[];for(let m=0;m<1440;m+=c.intervalMinutes)a.push(hhmm(m));return a},[c.intervalMinutes]);
 const windows=useMemo(()=>Object.values(store.schedule).filter(d=>d.enabled&&d.open&&d.close).map(d=>({open:d.open,close:d.close})),[store.schedule]);
 const operational=useMemo(()=>times.filter(t=>c.enabledTimes.includes(t)||windows.some(w=>inside(t,w.open,w.close))),[times,c.enabledTimes,windows]);
 const visible=showAll?times:[...new Set([...operational,...c.enabledTimes])].sort((a,b)=>mins(a)-mins(b));
 const range=useMemo(()=>{if(!windows.length)return"Sem horário na semana";const a=windows.map(w=>w.open).sort(),b=windows.map(w=>w.close).sort(),h=(t:string)=>t.endsWith(":00")?`${Number(t.slice(0,2))}h`:`${Number(t.slice(0,2))}h${t.slice(3)}`;return`${h(a[0])} – ${h(b[b.length-1])}`},[windows]);
 const capacity=c.enabledTimes.reduce((total,t)=>total+(c.capacityByTime[t]??c.defaultCapacity),0),active=c.enabledTimes.length;
 const setInterval=(minutes:30|60)=>{pulse();setC(v=>({...v,intervalMinutes:minutes,enabledTimes:v.enabledTimes.filter(t=>mins(t)%minutes===0),capacityByTime:Object.fromEntries(Object.entries(v.capacityByTime).filter(([t])=>mins(t)%minutes===0))}))};
 const selectVisible=()=>{pulse();setC(v=>({...v,enabledTimes:[...new Set([...v.enabledTimes,...visible])].sort()}))};
 const chosen=[...c.enabledTimes].sort((a,b)=>mins(a)-mins(b));
 const toggle=(t:string)=>{pulse();setC(v=>({...v,enabledTimes:v.enabledTimes.includes(t)?v.enabledTimes.filter(x=>x!==t):[...v.enabledTimes,t].sort()}))};
 const period=(a:number,b:number)=>{pulse();setC(v=>({...v,enabledTimes:[...new Set([...v.enabledTimes,...times.filter(t=>{const x=mins(t);return x>=a&&x<=b})])].sort()}))};
 const dirty=JSON.stringify(c)!==savedRef.current;
 const save=async()=>{if(busy)return;const snapshot=c;setBusy(true);setMsg("");try{await saveSchedulingConfig(snapshot);savedRef.current=JSON.stringify(snapshot);pulse(true);setMsg("Agendamentos salvos e publicados.")}catch(e){console.error(e);haptic("error");setMsg("Não foi possível salvar os agendamentos.")}finally{setBusy(false)}};
 return <section className={styles.screen} data-scheduling-enabled={c.enabled}>
  <div className={styles.status}>
   <AdminSwitch label="Pedidos agendados" detail={c.enabled?"Clientes podem reservar horários":"Só pedidos para agora"} checked={c.enabled} onChange={(on)=>{pulse();setC(v=>({...v,enabled:on}))}} />
   <div className={styles.hours}><Clock3 size={18} aria-hidden="true"/><span>Funcionamento da loja</span><strong>{range}</strong></div>
  </div>
  <AdminSection title="Configuração da agenda">
   <AdminPills label="Intervalo entre horários" options={[[30,"30 minutos"],[60,"60 minutos"]]} value={c.intervalMinutes as 30|60} onChange={setInterval} />
   <div className={styles.fields}>
    <label><span>Pedidos por horário</span><AdminNumberField label="Pedidos por horário" min={1} max={50} value={c.defaultCapacity} onChange={raw=>setC(v=>({...v,defaultCapacity:Math.max(1,Number(raw)||1)}))}/></label>
    <label><span>Antecedência (min)</span><AdminNumberField label="Antecedência em minutos" min={0} step={15} value={c.leadMinutes} onChange={raw=>setC(v=>({...v,leadMinutes:Math.max(0,Number(raw)||0)}))}/></label>
   </div>
  </AdminSection>
  <AdminSection title="Horários disponíveis" aside={active===1?"1 ativo":`${active} ativos`} hint="Toque nos horários que deseja oferecer aos clientes.">
   <div className={styles.bulk}><button type="button" className={styles.selectAll} disabled={!visible.length} onClick={selectVisible}>Selecionar todos</button><button type="button" disabled={!active} onClick={()=>{pulse();setC(v=>({...v,enabledTimes:[],capacityByTime:{}}))}}>Limpar</button></div>
   {visible.length?<div className={styles.slots}>{visible.map(t=><button type="button" key={t} aria-pressed={c.enabledTimes.includes(t)} aria-label={`${t}, ${c.enabledTimes.includes(t)?"disponível":"bloqueado"}`} onClick={()=>toggle(t)}>{t}</button>)}</div>:<p className={styles.empty}>Nenhum horário nesta janela. Use “Ver o dia inteiro” em Mais opções.</p>}
   <p className={styles.legend} aria-hidden="true"><i data-on="true"/>Disponível<i/>Bloqueado</p>
   <details className={styles.more}>
    <summary>Mais opções<ChevronDown size={16} aria-hidden="true"/></summary>
    <div className={styles.bulk}><button type="button" onClick={()=>period(660,840)}>Almoço 11–14h</button><button type="button" onClick={()=>period(1080,1410)}>Noite 18–23:30</button><button type="button" aria-pressed={showAll} onClick={()=>{pulse();setShowAll(v=>!v)}}>{showAll?"Ver só o funcionamento":"Ver o dia inteiro"}</button></div>
    {chosen.length>0&&<div className={styles.perSlot}><span>Vagas por horário</span><div>{chosen.map(t=><label key={t}><span>{t}</span><AdminNumberField label={`Capacidade ${t}`} min={1} max={50} value={c.capacityByTime[t]??c.defaultCapacity} onChange={raw=>setC(v=>({...v,capacityByTime:{...v.capacityByTime,[t]:Math.max(1,Number(raw)||1)}}))}/></label>)}</div></div>}
   </details>
  </AdminSection>
  <AdminSummary icon={<CalendarCheck size={26}/>} label="Capacidade nominal da agenda" value={capacity===1?"1 pedido":`${capacity} pedidos`} detail={active===1?"1 horário selecionado":`${active} horários selecionados`} />
  {msg&&<div className={styles.feedback} role="status">{msg}</div>}
  <button type="button" className={styles.save} data-dirty={dirty} disabled={busy||!dirty} onClick={()=>void save()}>{busy?"Salvando…":dirty?<><Save size={16} aria-hidden="true"/>Salvar alterações</>:"Tudo salvo"}</button>
 </section>
}
