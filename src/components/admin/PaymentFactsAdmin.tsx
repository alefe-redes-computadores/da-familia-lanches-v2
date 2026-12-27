"use client";
import { useCallback, useEffect, useState } from "react";
import { doc, getDoc, getDocFromServer, serverTimestamp, setDoc } from "firebase/firestore";
import { Plus, Save, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { recordChange } from "@/lib/changeHistoryClient";
import { AdminPills, AdminSection } from "@/components/admin/ui/AdminSection";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { ChangeHistory } from "./ChangeHistory";
import { CHECKOUT_PAYMENT_LABELS, CHECKOUT_PAYMENT_METHODS } from "@/lib/checkoutPaymentMethods";
import { EMPTY_PAYMENT_FACTS, FACT_CATEGORIES, PAYMENT_FACTS_DOC, normalizePaymentFacts, plainFact, type FactCategory, type FactStatus, type PaymentFacts } from "@/lib/paymentFacts";
import { AdminErrorState, AdminLoadingState } from "@/components/admin/ui/AdminState";
import styles from "./StoreProfileAdmin.module.css";

const STATUS: ReadonlyArray<readonly [FactStatus, string]> = [["accepted", "Aceitamos"], ["refused", "Não aceitamos"], ["disabled", "Desativado"]];
const same = (a: PaymentFacts, b: PaymentFacts) => JSON.stringify(a) === JSON.stringify(b);

/** Fatos de pagamento que o Bão conta e o fechamento respeita. Nada vem preenchido: sem cadastro é "não informado". */
export function PaymentFactsAdmin() {
  const [saved, setSaved] = useState<PaymentFacts | null>(null);
  const [draft, setDraft] = useState<PaymentFacts>(EMPTY_PAYMENT_FACTS);
  const [category, setCategory] = useState<FactCategory>("brand");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(() => {
    void getDoc(doc(db, "settings", PAYMENT_FACTS_DOC)).then((snap) => {
      const value = normalizePaymentFacts(snap.exists() ? snap.data() : null);
      setSaved(value); setDraft(value);
    }).catch(() => setMessage("Não consegui carregar o cadastro agora. Nada foi alterado."));
  }, []);
  useEffect(load, [load]);

  const dirty = saved !== null && !same(saved, draft);
  const known = draft.facts.filter((fact) => fact.category === category);
  const repeated = draft.facts.some((fact) => fact.id === `${category}:${plainFact(name)}`);
  const add = () => {
    if (!plainFact(name) || repeated) return;
    setDraft(normalizePaymentFacts({ ...draft, facts: [...draft.facts, { category, name, status: "accepted", note: "" }] }));
    setName("");
  };
  const change = (id: string, patch: { status?: FactStatus; note?: string }) => setDraft((current) => ({ ...current, facts: current.facts.map((fact) => fact.id === id ? { ...fact, ...patch } : fact) }));
  const save = async () => {
    if (!saved || busy) return;
    setBusy(true); setMessage("");
    try {
      const value = normalizePaymentFacts(draft);
      const ref = doc(db, "settings", PAYMENT_FACTS_DOC);
      const previous = await getDocFromServer(ref).then((snap) => snap.data() ?? null);
      // Quem salvou em outra aba não é sobrescrito sem ver.
      if (!same(normalizePaymentFacts(previous), saved)) { setMessage("O cadastro mudou em outro lugar. Recarreguei para você conferir."); load(); return; }
      await setDoc(ref, { schemaVersion: 1, ...value, updatedAt: serverTimestamp() });
      recordChange("paymentFacts", previous);
      setSaved(value); setDraft(value); setMessage("Formas de pagamento salvas. Já vale no Site."); haptic("success");
    } catch (error) { console.error(error); setMessage("Não foi possível salvar."); haptic("error"); }
    finally { setBusy(false); }
  };

  // Sem leitura confirmada não há valor para mostrar: "desligado" ou zero aqui pareceria cadastro real.
  if (saved === null) return <div className={styles.screen}>{message ? <AdminErrorState message={message} onRetry={() => { setMessage(""); load(); }} /> : <AdminLoadingState compact label="Conferindo o cadastro" />}</div>;
  const lastMethod = CHECKOUT_PAYMENT_METHODS.length - draft.disabledMethods.length === 1;
  return <div className={styles.screen}>
    <AdminSection title="Formas de pagamento" aside={draft.facts.some((fact) => fact.status !== "disabled") ? `${draft.facts.filter((fact) => fact.status !== "disabled").length} informadas` : undefined} hint="O Bão responde com o que estiver aqui. O que não for cadastrado continua como não informado, nunca como recusado.">
      {CHECKOUT_PAYMENT_METHODS.map((method) => { const on = !draft.disabledMethods.includes(method);
        return <AdminSwitch key={method} label={`${CHECKOUT_PAYMENT_LABELS[method]} no pedido pelo Site`} detail={on ? "Disponível ao finalizar" : "Desligado ao finalizar"} checked={on} disabled={saved === null || (on && lastMethod)}
          onChange={(next) => setDraft((current) => ({ ...current, disabledMethods: next ? current.disabledMethods.filter((item) => item !== method) : [...current.disabledMethods, method] }))} />; })}
      <AdminPills label="Tipo de informação" options={FACT_CATEGORIES} value={category} onChange={setCategory} />
      {category === "condition" && <p className={styles.message}>Condição é só informação: o Bão conta ao cliente, mas o fechamento não cobra nem bloqueia por ela. O fechamento aplica as formas ligadas ou desligadas acima, além de horários, taxas e cupons já cadastrados.</p>}
      {category === "brand" && !known.length && <p className={styles.message}>Nenhuma bandeira informada ainda. Enquanto não houver cadastro, o Bão diz que não sabe quais cartões a loja aceita.</p>}
      {known.map((fact) => <div key={fact.id} className={styles.fact}>
        <div className={styles.factHead}><strong>{fact.name}</strong>
          <button type="button" aria-label={`Excluir ${fact.name}`} onClick={() => setDraft((current) => ({ ...current, facts: current.facts.filter((item) => item.id !== fact.id) }))}><Trash2 size={18} aria-hidden="true" /></button></div>
        {category !== "condition" && <AdminPills label={`Situação de ${fact.name}`} options={STATUS} value={fact.status} onChange={(status) => change(fact.id, { status })} />}
        <label>Detalhe para o cliente (opcional)<input value={fact.note} maxLength={140} onChange={(event) => change(fact.id, { note: event.target.value })} /></label>
      </div>)}
      <div className={styles.addFact}>
        <label>Nome<input value={name} maxLength={40} disabled={saved === null} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} /></label>
        <button type="button" className={styles.edit} disabled={saved === null || !plainFact(name) || repeated} onClick={add}><Plus size={16} aria-hidden="true" />{repeated ? "Já cadastrado" : "Incluir"}</button>
      </div>
      <div className={styles.fields}><label className={styles.wide}>Tempo de entrega informado ao cliente (opcional)<input value={draft.deliveryTime} maxLength={140} disabled={saved === null} onChange={(event) => setDraft({ ...draft, deliveryTime: event.target.value })} /></label></div>
      {message && <p role="status" className={styles.message}>{message}</p>}
      <button type="button" className={styles.save} disabled={!dirty || busy} onClick={() => void save()}><Save size={18} aria-hidden="true" />{busy ? "Salvando…" : dirty ? "Salvar pagamentos" : "Sem alterações"}</button>
      <ChangeHistory target="paymentFacts" onReverted={load} />
    </AdminSection>
  </div>;
}
