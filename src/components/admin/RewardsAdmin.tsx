"use client";

import { flagFieldSoon } from "@/lib/fieldFeedback";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoLoyalty } from "@/lib/baoDomains";
import { useEffect, useState } from "react";
import { getDocFromServer, doc, serverTimestamp, runTransaction } from "firebase/firestore";
import {rewardConfigFingerprint,validateRewardDraft} from "@/lib/rewardConfigDraft";
import { Gift, Save, RefreshCw } from "lucide-react";
import { db } from "@/lib/firebase";
import {
  DEFAULT_REWARDS_CONFIG,
  normalizeRewardsConfig,
  REWARDS_CONFIG_COLLECTION,
  REWARDS_CONFIG_ID,
  type RewardDiscountType,
} from "@/lib/rewards";
import { haptic } from "@/lib/haptics";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminSection, AdminSummary } from "@/components/admin/ui/AdminSection";
import styles from "./RewardsAdmin.module.css";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { loyaltyNumbers } from "@/lib/adminInsights";
import { LoyaltySimulationPanel } from "./LoyaltySimulationPanel";
import { ChangeHistory } from "./ChangeHistory";
import { recordChange } from "@/lib/changeHistoryClient";
import type { AdminOrder } from "@/lib/adminOrders";
import type { LoyaltyRule } from "@/lib/adminInsights";

const numberValue = (value: string, fallback: number) => {
  const normalized = String(value ?? "").includes(",")
    ? String(value).replace(/\./g, "").replace(",", ".")
    : String(value);
  const parsed = Number(normalized.replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : fallback;
};

const moneyTyping = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  return digits ? (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
};

const moneyText = (value: string | number) =>
  numberValue(String(value), 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function RewardsAdmin({ pedidos = null }: { pedidos?: AdminOrder[] | null }) {
  const [active, setActive] = useState(false);
  const [title, setTitle] = useState(DEFAULT_REWARDS_CONFIG.title);
  const [description, setDescription] = useState(DEFAULT_REWARDS_CONFIG.description);
  const [everyOrders, setEveryOrders] = useState(String(DEFAULT_REWARDS_CONFIG.everyOrders));
  const [discountType, setDiscountType] = useState<RewardDiscountType>("fixed");
  const [discountValue, setDiscountValue] = useState(moneyText(DEFAULT_REWARDS_CONFIG.discountValue));
  const [minOrder, setMinOrder] = useState(moneyText(DEFAULT_REWARDS_CONFIG.minOrder));
  const [expiresDays, setExpiresDays] = useState(String(DEFAULT_REWARDS_CONFIG.expiresDays));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [loadedFingerprint,setLoadedFingerprint]=useState<string|null>(null);
  const [reloadKey,setReloadKey]=useState(0);
  const [loading,setLoading]=useState(true);
  const [savedRule,setSavedRule]=useState<LoyaltyRule|null>(null);

  useEffect(() => {
    let alive = true;

    setLoading(true);setLoadedFingerprint(null);
    void getDocFromServer(doc(db, REWARDS_CONFIG_COLLECTION, REWARDS_CONFIG_ID))
      .then((snapshot) => {
        if (!alive) return;

        const config = snapshot.exists()
          ? normalizeRewardsConfig(snapshot.data())
          : DEFAULT_REWARDS_CONFIG;

        setLoadedFingerprint(rewardConfigFingerprint(snapshot.exists()?snapshot.data():undefined));
        setActive(config.active);
        setTitle(config.title);
        setDescription(config.description);
        setEveryOrders(String(config.everyOrders));
        setDiscountType(config.discountType);
        setDiscountValue(config.discountType === "fixed" ? moneyText(config.discountValue) : String(config.discountValue));
        setMinOrder(moneyText(config.minOrder));
        setExpiresDays(String(config.expiresDays));
        setSavedRule(snapshot.exists()?config:null);
      })
      .catch((error) => {
        console.error("[admin-rewards] load", error);
        if (alive) setFeedback("Não foi possível carregar a campanha. Consulte novamente antes de editar.");
      }).finally(()=>{if(alive)setLoading(false);});

    return () => { alive = false; };
  }, [reloadKey]);

  const save = async () => {
    if(saving||loading||loadedFingerprint===null)return;
    const validated=validateRewardDraft({everyOrders,discountType,discountValue,minOrder,expiresDays});
    if(!validated.ok){setFeedback(validated.message);haptic("error");return;}
    setSaving(true);
    setFeedback("");

    try {
      const ref=doc(db,REWARDS_CONFIG_COLLECTION,REWARDS_CONFIG_ID);
      const payload={
        active,
        title: title.trim() || DEFAULT_REWARDS_CONFIG.title,
        description: description.trim() || DEFAULT_REWARDS_CONFIG.description,
        discountType,
        ...validated.value,
        updatedAt: serverTimestamp(),
      };
      let previous:unknown=null;await runTransaction(db,async tx=>{const latest=await tx.get(ref);previous=latest.data()??null;if(rewardConfigFingerprint(latest.exists()?latest.data():undefined)!==loadedFingerprint)throw Error("CAMPAIGN_CHANGED");tx.set(ref,payload,{merge:true});});
      // A fresh read is required before a second edit, including the committed timestamp.
      setLoadedFingerprint(null);setReloadKey(k=>k+1);
      recordChange("loyalty",previous);

      setFeedback("Campanha salva.");
      haptic("success");
    } catch (error) {
      console.error(error);
      if(error instanceof Error&&error.message==="CAMPAIGN_CHANGED"){setLoadedFingerprint(null);setFeedback("A campanha foi alterada por outra sessão. Consulte novamente antes de salvar; seu rascunho não foi gravado.");}
      else setFeedback("Não foi possível salvar a campanha.");
      haptic("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.wrap}>
      {loadedFingerprint===null&&<div className={styles.notice} role="status"><strong>{loading?"Consultando campanha":"Configuração a confirmar"}</strong><p>É necessário confirmar a configuração atual antes de salvar.</p>{!loading&&<button className={styles.save} type="button" onClick={()=>{setFeedback("");setReloadKey(k=>k+1);}}><RefreshCw size={15}/>Consultar novamente</button>}</div>}
      <div className={styles.statusCard} data-active={active}>
        <AdminSwitch label={active ? "Fidelidade ativa" : "Fidelidade pausada"} detail="Somente pedidos marcados como Finalizado contam. A mudança vale ao salvar." checked={active} disabled={loading||saving||loadedFingerprint===null} onChange={(on) => { haptic("step"); setActive(on); }} />
      </div>

      {pedidos && (() => { const n = loyaltyNumbers(pedidos); return <><dl className={styles.numbers} aria-label="Fidelidade nos pedidos carregados">
        <div><dt>Participantes</dt><dd>{n.participants}</dd></div>
        <div><dt>Benefícios usados</dt><dd>{n.redeemed}</dd></div>
        <div><dt>Concedido</dt><dd>{n.granted.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</dd></div>
      </dl><p className={styles.numbersNote}>Nos pedidos carregados neste painel.</p></>; })()}

      <section className={styles.card}>
        <AdminSection title="Campanha">
        <label><span>Nome da campanha</span><input value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label><span>Descrição para o cliente</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} /></label>

        </AdminSection>

        {savedRule && (() => { const finding = baoLoyalty({ ...savedRule, active }); return finding && <BaoNote headline={finding.title} tag={finding.tag} action={{ label: finding.action!, onClick: () => flagFieldSoon('[data-field="reward-discount"]') }}><p>{finding.text}</p></BaoNote>; })()}
        <AdminSection title="Regra do benefício">
        <div className={styles.grid}>
          <label><span>A cada quantos pedidos?</span><input value={everyOrders} onChange={(event) => setEveryOrders(event.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" /></label>
          <div><AdminChoiceSelect label="Tipo de benefício" value={discountType} onChange={(next:RewardDiscountType)=>{
            setDiscountType(next);
            if(next === "fixed") setDiscountValue(moneyText(discountValue));
          }} options={[{value:"fixed",label:"Valor em R$"},{value:"percent",label:"Porcentagem"}]}/></div>
          <label><span>{discountType === "percent" ? "Desconto (%)" : "Desconto (R$)"}</span><input data-field="reward-discount" value={discountValue} onChange={(event) => setDiscountValue(discountType === "fixed" ? moneyTyping(event.target.value) : event.target.value.replace(/[^\d,.]/g, ""))} onBlur={() => discountType === "fixed" && setDiscountValue(moneyText(discountValue))} inputMode="decimal" /></label>
          <label><span>Pedido mínimo (R$)</span><input value={minOrder} onChange={(event) => setMinOrder(moneyTyping(event.target.value))} onBlur={() => setMinOrder(moneyText(minOrder))} inputMode="decimal" /></label>
          <label><span>Validade (dias)</span><input value={expiresDays} onChange={(event) => setExpiresDays(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" /></label>
        </div>

        </AdminSection>

        <div className={styles.rewardSummary} role="status"><AdminSummary icon={<Gift size={24}/>} label="Como o cliente ganha" value={discountType==="percent"?`${discountValue||"?"}% de desconto`:`R$ ${discountValue||"?"} de desconto`} detail={`A cada ${everyOrders||"?"} pedidos finalizados, o cliente ganha ${discountType==="percent"?`${discountValue||"?"}% de desconto`:`R$ ${discountValue||"?"} de desconto`}${minOrder&&minOrder!=="0,00"?`, em pedido a partir de R$ ${minOrder}`:""}, válido por ${expiresDays||"?"} dias.`} /></div>

        {pedidos && <LoyaltySimulationPanel orders={pedidos} saved={savedRule} draft={{ everyOrders, discountType, discountValue, minOrder, expiresDays }} />}

        <ChangeHistory target="loyalty" onReverted={()=>{setFeedback("Mudança desfeita. A campanha voltou ao que era antes.");setReloadKey(k=>k+1);}} />

        <details data-dfl-fold="" className={styles.rule}><summary><div><strong>Como funciona</strong></div></summary><p>A recompensa é criada quando você finaliza o pedido que completa uma meta. Cada meta gera uma só recompensa, sem duplicar.</p></details>

        {feedback && <div className={styles.feedback}>{feedback}</div>}

        <button className={styles.save} type="button" onClick={() => void save()} disabled={saving||loading||loadedFingerprint===null}>
          {saving ? "Salvando…" : <><Save size={15}/>Salvar campanha</>}
        </button>
      </section>
    </div>
  );
}
