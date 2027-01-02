"use client";
import { useEffect, useState } from "react";
import { Save, Truck } from "lucide-react";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminSection, AdminSummary } from "@/components/admin/ui/AdminSection";
import { haptic } from "@/lib/haptics";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DEFAULT_COMMERCIAL_SETTINGS, getCommercialSettings, type CommercialSettings } from "@/lib/commercialSettings";
import { AdminErrorState, AdminLoadingState } from "@/components/admin/ui/AdminState";
import styles from "./FreeDeliveryAdmin.module.css";

const moneyTyping = (value: string) => {
  const digits=value.replace(/\D/g,"").slice(0,10);
  return digits ? (Number(digits)/100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}) : "";
};
const moneyNumber = (value: string) => {
  const normalized=value.replace(/\./g,"").replace(",",".").replace(/[^\d.]/g,"");
  const parsed=Number(normalized);
  return Number.isFinite(parsed)?Math.max(0,parsed):0;
};
const fingerprint = (on: boolean, global: number, special: number, list: string[]) => JSON.stringify([on, global, special, [...list].sort()]);
const key = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const moneyText = (value: number) =>
  Number(value||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});

export function FreeDeliveryAdmin() {
  const [draft, setDraft] = useState<CommercialSettings>(DEFAULT_COMMERCIAL_SETTINGS);
  const [districts, setDistricts] = useState<string[]>([]);
  const [registered, setRegistered] = useState<string[]>([]);
  const [other, setOther] = useState("");
  // o que está gravado, para o botão só acender quando houver mudança
  const [savedState, setSavedState] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);
  const [globalMinimumText,setGlobalMinimumText]=useState("");
  const [neighborhoodMinimumText,setNeighborhoodMinimumText]=useState("");
  useEffect(() => { void getCommercialSettings().then((value) => {
    setDraft(value); setDistricts(value.freeNeighborhoods); setGlobalMinimumText(moneyText(value.globalMinimum)); setNeighborhoodMinimumText(moneyText(value.neighborhoodMinimum));
    setSavedState(fingerprint(value.freeDeliveryEnabled, value.globalMinimum, value.neighborhoodMinimum, value.freeNeighborhoods));
  }).catch(() => setMessage("Não foi possível carregar a promoção de entrega.")); }, [reload]);
  useEffect(() => { void getDoc(doc(db,"TaxasDeEntrega","bairros","lista","tabela")).then((snap) => {
    const list = snap.data()?.data;
    setRegistered(Array.isArray(list) ? list.map((item: { nome?: string }) => String(item.nome ?? "").trim()).filter(Boolean) : []);
  }).catch(() => undefined); }, []);
  // cadastrados + os já salvos que não estão na tabela (nada some sem o gestor desmarcar)
  const choices = [...registered, ...districts.filter((d) => !registered.some((r) => key(r) === key(d)))].sort((a,b) => a.localeCompare(b,"pt-BR"));
  const chosen = (name: string) => districts.some((d) => key(d) === key(name));
  const toggle = (name: string) => { haptic("step"); setDistricts((list) => list.some((d) => key(d) === key(name)) ? list.filter((d) => key(d) !== key(name)) : [...list, name]); };
  const addOther = () => { const name = other.trim(); if (name && !chosen(name)) toggle(name); setOther(""); };
  const save = async () => {
    setSaving(true); setMessage("");
    try {
      const freeNeighborhoods = [...new Set(districts.map((v) => v.trim()).filter(Boolean))].slice(0,100);
      const next = {...draft, globalMinimum: moneyNumber(globalMinimumText), neighborhoodMinimum: moneyNumber(neighborhoodMinimumText), freeNeighborhoods};
      await setDoc(doc(db,"settings","commercial"), {...next,schemaVersion:1,updatedAt:serverTimestamp()},{merge:true});
      setDraft(next); setDistricts(freeNeighborhoods); setSavedState(fingerprint(next.freeDeliveryEnabled, next.globalMinimum, next.neighborhoodMinimum, freeNeighborhoods)); setMessage("Promoção de entrega atualizada."); haptic("success");
    } catch (error) { console.error(error); setMessage("Não foi possível salvar a promoção de entrega."); haptic("error"); }
    finally { setSaving(false); }
  };
  const minimum = moneyNumber(globalMinimumText), special = moneyNumber(neighborhoodMinimumText);
  const dirty = savedState !== "" && fingerprint(draft.freeDeliveryEnabled, minimum, special, districts) !== savedState;
  const brl = (value: number) => `R$ ${moneyText(value)}`;
  // Sem leitura confirmada não há valor para mostrar: "desligado" ou zero aqui pareceria cadastro real.
  if (savedState === "") return <section className={styles.screen}>{message ? <AdminErrorState message={message} onRetry={() => { setMessage(""); setReload((value) => value + 1); }} /> : <AdminLoadingState compact label="Conferindo o cadastro" />}</section>;
  return <section className={styles.screen}>
    <div className={styles.status}>
      <AdminSwitch label="Frete grátis" detail={draft.freeDeliveryEnabled ? `A partir de ${brl(minimum)}` : "Campanha pausada"} checked={draft.freeDeliveryEnabled} onChange={(on) => { haptic("step"); setDraft((v) => ({ ...v, freeDeliveryEnabled: on })); }} />
    </div>
    <AdminSection title="Valor mínimo">
      <div className={styles.fields}>
        <label><span>Mínimo geral (R$)</span><input inputMode="decimal" value={globalMinimumText} onChange={(e)=>setGlobalMinimumText(moneyTyping(e.target.value))} onBlur={()=>setGlobalMinimumText(moneyText(moneyNumber(globalMinimumText)))}/></label>
        <label><span>Mínimo especial (R$)</span><input inputMode="decimal" value={neighborhoodMinimumText} onChange={(e)=>setNeighborhoodMinimumText(moneyTyping(e.target.value))} onBlur={()=>setNeighborhoodMinimumText(moneyText(moneyNumber(neighborhoodMinimumText)))}/></label>
      </div>
    </AdminSection>
    <AdminSection title="Bairros com mínimo especial" aside={districts.length === 1 ? "1 bairro" : `${districts.length} bairros`} hint="Toque nos bairros. Com mínimo especial zero, eles não pagam entrega.">
      {choices.length ? <div className={styles.districts}>{choices.map((name) => <button type="button" key={name} aria-pressed={chosen(name)} onClick={() => toggle(name)}>{name}</button>)}</div> : <p className={styles.empty}>Cadastre os bairros nas taxas de entrega para escolher aqui.</p>}
      <details className={styles.more}>
        <summary>Outro bairro</summary>
        <div className={styles.addOther}><input value={other} onChange={(e) => setOther(e.target.value)} placeholder="Nome do bairro" aria-label="Outro bairro"/><button type="button" onClick={addOther}>Incluir</button></div>
      </details>
    </AdminSection>
    <AdminSummary icon={<Truck size={26}/>} label="Como o cliente recebe" value={draft.freeDeliveryEnabled ? `Grátis a partir de ${brl(minimum)}` : "Sem frete grátis"} detail={draft.freeDeliveryEnabled && districts.length ? `${districts.length === 1 ? "1 bairro" : `${districts.length} bairros`} com mínimo de ${brl(special)}` : "Vale a taxa de entrega de cada bairro"} />
    {message && <div className={styles.feedback} role="status">{message}</div>}
    <button type="button" className={styles.save} disabled={saving || !dirty} onClick={()=>void save()}>{saving?"Salvando…":dirty?<><Save size={16} aria-hidden="true"/>Salvar frete grátis</>:"Frete grátis salvo"}</button>
  </section>;
}
