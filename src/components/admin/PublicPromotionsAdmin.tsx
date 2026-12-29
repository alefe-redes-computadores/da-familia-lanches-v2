"use client";
import { publicarMudancaNoSite } from "@/lib/publicarCardapio";
import { useEffect,useState } from "react";
import { BadgePercent, Save, Sparkles } from "lucide-react";
import { doc,getDoc,serverTimestamp,setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normalizeCoupon } from "@/lib/coupons";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { couponSummary, showcaseChoices, type ShowcaseCoupon } from "@/lib/couponShowcase";
import styles from "./PublicPromotionsAdmin.module.css";
import { haptic } from "@/lib/haptics";
export function PublicPromotionsAdmin({ coupons }: { coupons: ShowcaseCoupon[] }) {
  const [published, setPublished] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    void getDoc(doc(db, "settings", "publicPromotions")).then((snap) => {
      const items = snap.exists() && Array.isArray(snap.data()?.items) ? snap.data().items as Array<{ code?: unknown }> : [];
      const codes = items.map((x) => String(x.code ?? "").trim().toUpperCase()).filter(Boolean);
      setPublished(codes); setSelected(codes); setLoaded(true);
    }).catch(() => setFeedback("Não foi possível carregar a vitrine pública."));
  }, []);
  const choices = showcaseChoices(coupons, published, Date.now());
  const chosen = choices.filter((c) => selected.includes(c.code));
  const changed = [...selected].sort().join() !== [...published].sort().join();
  const save = async () => {
    const requested = chosen.map((c) => c.code).slice(0, 12);
    setSaving(true); setFeedback("");
    try {
      const snapshots=await Promise.all(requested.map(async(code)=>({code,snap:await getDoc(doc(db,"Cupons",code))})));const items=[];const ignored:string[]=[];for(const{code,snap}of snapshots){if(!snap.exists()){ignored.push(code);continue;}const c=normalizeCoupon(snap.id,snap.data());const expired=Boolean(c.expiresAt&&c.expiresAt.toMillis()<Date.now());const future=Boolean(c.startsAt&&c.startsAt.toMillis()>Date.now());if(!c.active||c.value<=0||expired||future){ignored.push(code);continue;}items.push({code:c.code,active:true,type:c.type,value:c.value,minOrder:c.minOrder,startsAt:c.startsAt,expiresAt:c.expiresAt,description:c.description,...(c.firstPurchaseOnly?{firstPurchaseOnly:true}:{}),...(c.stackWithPromotions===false?{stackWithPromotions:false}:{}),...(c.maxUses?{maxUses:c.maxUses}:{}),...(c.perCustomerLimit?{perCustomerLimit:c.perCustomerLimit}:{})});}await setDoc(doc(db,"settings","publicPromotions"),{schemaVersion:1,items,updatedAt:serverTimestamp()},{merge:true});await publicarMudancaNoSite();const next=items.map((x)=>x.code);setPublished(next); setSelected(next);
      setFeedback(ignored.length ? `Vitrine atualizada. Ficaram de fora (pausados, vencidos ou que ainda não começaram): ${ignored.join(", ")}.` : next.length === 1 ? "Vitrine atualizada com 1 cupom." : `Vitrine atualizada com ${next.length} cupons.`);
      haptic("success");
    } catch (error) { console.error("Erro ao publicar promoções", error); setFeedback("Não foi possível atualizar a vitrine."); haptic("error"); } finally { setSaving(false); }
  };
  if (!choices.length) return null;
  return <section className={styles.card} aria-label="Cupons na vitrine">
    <div className={styles.heading}><div><strong><Sparkles size={17} aria-hidden="true"/>Cupons na vitrine</strong><p>Escolha quais ofertas os clientes veem.</p></div></div>
    <div className={styles.choices}>{choices.map((c) => <AdminSwitch key={c.code} icon={<BadgePercent size={18} aria-hidden="true"/>} label={c.code} detail={c.blocked ? `${couponSummary(c)} · ${c.blocked}: sai da vitrine ao salvar` : couponSummary(c)} checked={selected.includes(c.code)} disabled={!loaded || saving || (!selected.includes(c.code) && (Boolean(c.blocked) || selected.length >= 12))} onChange={(on) => setSelected((current) => on ? [...current, c.code] : current.filter((code) => code !== c.code))} />)}</div>
    <p className={styles.count}>{chosen.length} de {choices.length} {choices.length === 1 ? "cupom selecionado" : "cupons selecionados"}. Os outros continuam valendo para quem digita o código.</p>
    {feedback && <div className={styles.feedback} role="status">{feedback}</div>}
    <button type="button" className={styles.save} disabled={!loaded || saving || !(changed || choices.some((c) => c.blocked && published.includes(c.code)))} onClick={() => void save()}>{saving ? "Publicando…" : <><Save size={15} aria-hidden="true"/>Salvar vitrine</>}</button>
  </section>;
}
