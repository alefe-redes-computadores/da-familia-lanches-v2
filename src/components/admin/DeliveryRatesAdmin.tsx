"use client";

import { flagFieldSoon } from "@/lib/fieldFeedback";
import { BaoNote } from "@/components/ui/BaoNote";
import { baoDelivery } from "@/lib/baoDomains";
import { useEffect, useMemo, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Check, Pencil, Plus, Save, Search, Trash2, Truck } from "lucide-react";
import { db } from "@/lib/firebase";
import { getDefaultDeliveryFee, SAFE_DEFAULT_DELIVERY_FEE, type DeliveryRate } from "@/lib/deliveryRates";
import { haptic } from "@/lib/haptics";
import { AdminSection, AdminSummary } from "@/components/admin/ui/AdminSection";
import styles from "./DeliveryRatesAdmin.module.css";
import { parseDeliveryFeeForAudit } from "@/lib/deliveryFeeAudit"; // DFL-R100-FINAL-POLISH

type EditableRate = DeliveryRate & { _key: string };

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const parseMoney = (value: string | number | undefined) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  const normalized = raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw;
  const parsed = Number(normalized.replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const moneyDraft = (value: string | number | undefined) =>
  parseMoney(value).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const moneyTyping = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  return digits ? (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
};

export function DeliveryRatesAdmin() {
  const [rates, setRates] = useState<EditableRate[]>([]);
  const [defaultFee, setDefaultFee] = useState(moneyDraft(SAFE_DEFAULT_DELIVERY_FEE));
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [newFee, setNewFee] = useState("0,00");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [removeConfirmKey, setRemoveConfirmKey] = useState("");
  const [editingKey, setEditingKey] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [showAllRates, setShowAllRates] = useState(false);
  // DFL-R98-MACRO-FINAL: revisao pontual de taxas zeradas.
  const [onlyZeroRates, setOnlyZeroRates] = useState(false);
  // o que está publicado, para o botão dizer se há algo a salvar
  const [published, setPublished] = useState("");

  const fingerprint = (list: EditableRate[], fee: string) => JSON.stringify([list.map((item) => [String(item.nome ?? "").trim(), parseMoney(item.taxa)]), parseMoney(fee)]);

  const load = async () => {
    setLoading(true);
    setMessage("");
    try {
      const [snap, fallback] = await Promise.all([
        getDoc(doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela")),
        getDefaultDeliveryFee(),
      ]);
      const rateData = snap.data()?.data;
      const list = Array.isArray(rateData) ? (rateData as DeliveryRate[]) : [];
      const loaded = list.map((item, index) => ({ ...item, _key: `${normalize(String(item.nome ?? ""))}-${index}` }));
      setRates(loaded);
      setDefaultFee(moneyDraft(fallback));
      setPublished(fingerprint(loaded, moneyDraft(fallback)));
    } catch (error) {
      console.error("Erro ao carregar taxas", error);
      setMessage("Não foi possível carregar a tabela de bairros.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const sorted = useMemo(() => rates
    .filter((item) => !search.trim() || normalize(String(item.nome ?? "")).includes(normalize(search)))
    .filter((item) => !onlyZeroRates || parseMoney(item.taxa) === 0)
    .sort((a, b) => String(a.nome ?? "").localeCompare(String(b.nome ?? ""), "pt-BR")), [rates, search, onlyZeroRates]);

  const visibleRates = search.trim() || showAllRates ? sorted : sorted.slice(0, 8);

  const invalidCount = rates.filter((item) => !String(item.nome ?? "").trim() || parseDeliveryFeeForAudit(item.taxa) === null).length;

  const updateRate = (key: string, patch: Partial<DeliveryRate>) =>
    setRates((current) => current.map((item) => item._key === key ? { ...item, ...patch } : item));

  const removeRate = (key: string, name: string) => {
    if (removeConfirmKey !== key) {
      setRemoveConfirmKey(key);
      setMessage(`Toque novamente em excluir para remover ${name}.`);
      haptic("step");
      return;
    }
    setRates((current) => current.filter((item) => item._key !== key));
    setRemoveConfirmKey("");
    setMessage(`${name} removido da edição. Salve para publicar.`);
    haptic("success");
  };

  // Editar segue a mesma regra de incluir: nome obrigatório e sem repetição.
  const finishEdit = (key: string) => {
    const current = rates.find((item) => item._key === key);
    const name = String(current?.nome ?? "").trim();
    if (!name) { flagFieldSoon('[data-field="rate-edit-name"]'); return setMessage("Informe o nome do bairro."); }
    if (rates.some((item) => item._key !== key && normalize(String(item.nome ?? "")) === normalize(name))) { flagFieldSoon('[data-field="rate-edit-name"]'); return setMessage("Esse bairro já está cadastrado."); }
    haptic("step"); setEditingKey(""); setRemoveConfirmKey(""); setMessage("");
  };

  const addRate = () => {
    const name = newName.trim();
    const fee = parseMoney(newFee);
    if (!name) { flagFieldSoon('[data-field="rate-name"]'); return setMessage("Informe o nome do bairro."); }
    if (rates.some((item) => normalize(String(item.nome ?? "")) === normalize(name))) return setMessage("Esse bairro já está cadastrado.");
    setRates((current) => [...current, { nome: name, taxa: fee, _key: `new-${Date.now()}` }]);
    setNewName("");
    setNewFee("0,00");
    setMessage("Bairro adicionado à edição. Salve para publicar.");
    haptic("success");
  };

  const save = async () => {
    const unnamed = rates.find((item) => !String(item.nome ?? "").trim());
    if (unnamed) { setEditingKey(unnamed._key); flagFieldSoon('[data-field="rate-edit-name"]'); return setMessage("Há um bairro sem nome. Escreva o nome ou toque em Excluir."); }
    const clean = rates
      .map(({ _key, ...item }) => ({ ...item, nome: String(item.nome ?? "").trim(), taxa: parseMoney(item.taxa) }))
      .filter((item) => item.nome);

    const seen = new Set<string>();
    for (const item of clean) {
      const key = normalize(item.nome || "");
      if (seen.has(key)) return setMessage(`Bairro duplicado: ${item.nome}.`);
      seen.add(key);
    }

    const fallback = parseMoney(defaultFee);
    setSaving(true);
    setMessage("");

    try {
      await Promise.all([
        setDoc(doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela"), { data: clean, updatedAt: serverTimestamp() }, { merge: true }),
        setDoc(doc(db, "settings", "delivery"), { schemaVersion: 1, defaultFee: fallback, updatedAt: serverTimestamp() }, { merge: true }),
      ]);
      const saved = clean.map((item, index) => ({ ...item, _key: `${normalize(item.nome || "")}-${index}` }));
      setRates(saved);
      setDefaultFee(moneyDraft(fallback));
      setPublished(fingerprint(saved, moneyDraft(fallback)));
      setMessage("Taxas de entrega publicadas.");
      haptic("success");
    } catch (error) {
      console.error("Erro ao salvar taxas", error);
      setMessage("Não foi possível salvar as taxas.");
      haptic("error");
    } finally {
      setSaving(false);
    }
  };

  const zeros = rates.filter((item) => parseMoney(item.taxa) === 0).length;
  const fees = rates.map((item) => parseMoney(item.taxa));
  const span = !fees.length ? money(parseMoney(defaultFee)) : Math.min(...fees) === Math.max(...fees) ? money(fees[0]) : `${money(Math.min(...fees))} – ${money(Math.max(...fees))}`;
  const dirty = !loading && published !== "" && fingerprint(rates, defaultFee) !== published;

  return <section className={styles.screen}>
    <div className={styles.status}>
      <label className={styles.fallback}>
        <span>Taxa padrão</span>
        <div className={styles.moneyInput}><b>R$</b><input inputMode="decimal" value={defaultFee} onChange={(e) => setDefaultFee(moneyTyping(e.target.value))} onBlur={() => setDefaultFee(moneyDraft(defaultFee))}/></div>
      </label>
      <p>Vale quando o bairro do cliente não está na lista.</p>
    </div>

    {!loading && !dirty && (() => { const finding = baoDelivery({ zeros, total: rates.length }); return finding && <BaoNote headline={finding.title} action={{ label: finding.action!, onClick: () => { const first = rates.find((item) => parseMoney(item.taxa) === 0); if (!first) return; setEditingKey(first._key); flagFieldSoon('[data-field="rate-edit-fee"]'); } }}><p>{finding.text}</p></BaoNote>; })()}
    <AdminSection title="Bairros" aside={rates.length === 1 ? "1 bairro" : <>{rates.length} bairros</>} hint="Toque em um bairro para editar.">
      {invalidCount > 0 && <p className={styles.warning} role="status">Para revisar antes de publicar: {invalidCount === 1 ? "1 bairro incompleto" : `${invalidCount} bairros incompletos`}.</p>}
      {!loading && (zeros > 0 || onlyZeroRates) && <div className={styles.filters} role="group" aria-label="Revisar taxas">
        <button type="button" aria-pressed={!onlyZeroRates} onClick={() => { setOnlyZeroRates(false); setShowAllRates(false); }}>Todos os bairros</button>
        <button type="button" aria-pressed={onlyZeroRates} onClick={() => { setOnlyZeroRates(true); setShowAllRates(true); }}>Taxas zeradas ({zeros})</button>
      </div>}
      {rates.length > 5 && <div className={styles.toolbar}>
        {(searchOpen || search)
          ? <label className={styles.searchBox}><Search size={16} aria-hidden="true"/><input autoFocus aria-label="Buscar bairro" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar bairro" onBlur={() => !search && setSearchOpen(false)}/></label>
          : <button type="button" className={styles.quiet} onClick={() => { haptic("step"); setSearchOpen(true); }}><Search size={16} aria-hidden="true"/>Buscar bairro</button>}
        {search.trim() && <button type="button" className={styles.r93ClearSearch} onClick={() => { setSearch(""); setSearchOpen(false); }}>Limpar busca ({sorted.length})</button>}
      </div>}

      {loading
        ? <p className={styles.empty}>Carregando tabela…</p>
        : <div className={styles.list}>
          {visibleRates.map((item) => {
            const editing = editingKey === item._key;
            return <div className={styles.row} data-editing={editing} key={item._key}>
              {editing
                ? <>
                    <input data-field="rate-edit-name" aria-label="Nome do bairro" className={styles.name} value={String(item.nome ?? "")} onChange={(e) => updateRate(item._key, { nome: e.target.value })}/>
                    <div className={styles.rate}><b>R$</b><input data-field="rate-edit-fee" inputMode="decimal" value={typeof item.taxa === "string" ? item.taxa : moneyDraft(item.taxa)} onChange={(e) => updateRate(item._key, { taxa: moneyTyping(e.target.value) })} onBlur={() => updateRate(item._key, { taxa: moneyDraft(item.taxa) })}/></div>
                    <div className={styles.rowActions}>
                      <button type="button" className={styles.done} onClick={() => finishEdit(item._key)}><Check size={14}/>Pronto</button>
                      <button type="button" className={styles.remove} data-confirm={removeConfirmKey === item._key} onClick={() => removeRate(item._key, String(item.nome ?? "Bairro"))}>{removeConfirmKey === item._key ? "Confirmar" : <><Trash2 size={14}/>Excluir</>}</button>
                    </div>
                  </>
                : <button type="button" className={styles.rateView} onClick={() => { haptic("step"); setEditingKey(item._key); setRemoveConfirmKey(""); }}>
                    <span className={styles.rateIdentity}>
                      <strong>{String(item.nome ?? "Bairro")}</strong>
                    </span>
                    <b>{money(parseMoney(item.taxa))}</b>
                    <span className={styles.editCue} aria-hidden="true"><Pencil size={13}/></span>
                  </button>}
            </div>;
          })}
          {!sorted.length && <p className={styles.empty}>{rates.length ? "Nenhum bairro encontrado." : "Nenhum bairro cadastrado. Todos pagam a taxa padrão."}</p>}
        </div>}

      {!loading && !search.trim() && !onlyZeroRates && sorted.length > 8 && (
        <button type="button" className={styles.quiet} onClick={() => { haptic("step"); setShowAllRates((value) => !value); }}>
          {showAllRates ? "Mostrar menos bairros" : `Ver todos os ${sorted.length} bairros`}
        </button>
      )}

      <details className={styles.add}>
        <summary><Plus size={16} aria-hidden="true"/>Adicionar bairro</summary>
        <div className={styles.addFields}>
          <input data-field="rate-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome do bairro" aria-label="Nome do bairro"/>
          <div className={styles.moneyInput}><b>R$</b><input inputMode="decimal" value={newFee} onChange={(e) => setNewFee(moneyTyping(e.target.value))} onBlur={() => setNewFee(moneyDraft(newFee))} placeholder="0,00" aria-label="Taxa do novo bairro em reais"/></div>
          <button type="button" className={styles.quiet} onClick={addRate}>Adicionar</button>
        </div>
      </details>
    </AdminSection>

    <AdminSummary icon={<Truck size={26}/>} label="Taxas cobradas na entrega" value={span} detail={`${rates.length === 1 ? "1 bairro" : `${rates.length} bairros`} · padrão ${money(parseMoney(defaultFee))}`} />

    {message && <div className={styles.feedback} role="status">{message}</div>}

    <button type="button" className={styles.save} disabled={saving || loading || !dirty} onClick={() => void save()}>
      {saving ? "Publicando…" : dirty ? <><Save size={16} aria-hidden="true"/>Publicar alterações</> : "Tudo publicado"}
    </button>
  </section>;
}
