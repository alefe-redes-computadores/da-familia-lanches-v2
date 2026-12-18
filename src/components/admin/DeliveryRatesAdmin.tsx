"use client";

import { useEffect, useMemo, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Check, MapPin, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { getDefaultDeliveryFee, SAFE_DEFAULT_DELIVERY_FEE, type DeliveryRate } from "@/lib/deliveryRates";
import { haptic } from "@/lib/haptics";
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
      setRates(list.map((item, index) => ({ ...item, _key: `${normalize(String(item.nome ?? ""))}-${index}` })));
      setDefaultFee(moneyDraft(fallback));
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

  const addRate = () => {
    const name = newName.trim();
    const fee = parseMoney(newFee);
    if (!name) return setMessage("Informe o nome do bairro.");
    if (rates.some((item) => normalize(String(item.nome ?? "")) === normalize(name))) return setMessage("Esse bairro já está cadastrado.");
    setRates((current) => [...current, { nome: name, taxa: fee, _key: `new-${Date.now()}` }]);
    setNewName("");
    setNewFee("0,00");
    setMessage("Bairro adicionado à edição. Salve para publicar.");
    haptic("success");
  };

  const save = async () => {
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
      setRates(clean.map((item, index) => ({ ...item, _key: `${normalize(item.nome || "")}-${index}` })));
      setDefaultFee(moneyDraft(fallback));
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

  return <section className={styles.card}>
    <div className={styles.head}>
      <div><span>TAXAS DE ENTREGA</span><strong>Bairros e valores</strong><p>Edite apenas o que precisar. Valores são formatados em real.</p></div>
      <b>{rates.length} bairros</b>
    </div>

    <div className={styles.topGrid}>
      <label className={styles.fallback}>
        <span>Taxa padrão</span>
        <div className={styles.moneyInput}><b>R$</b><input inputMode="decimal" value={defaultFee} onChange={(e) => setDefaultFee(moneyTyping(e.target.value))} onBlur={() => setDefaultFee(moneyDraft(defaultFee))}/></div>
        <small>Taxa padrão quando o bairro não for localizado.</small>
      </label>
      <div className={styles.health} data-warning={invalidCount > 0}>
        <span>Qualidade</span><strong>{invalidCount ? `${invalidCount} para revisar` : "Tabela saudável"}</strong><small>{invalidCount ? "Corrija antes de publicar." : "Nenhum problema encontrado."}</small>
      </div>
    </div>

    {/* DFL-R93-OPERACAO-MACRO — busca e conferência sem novas consultas. */}
    {!loading && (Boolean(search.trim()) || onlyZeroRates || invalidCount > 0) && <div className={styles.r93RateSummary} role="status">
      <span><strong>{sorted.length}</strong> no filtro atual</span>
      <span data-warning={invalidCount > 0}><strong>{invalidCount}</strong> para revisar</span>
    </div>}
    {!loading && rates.some((rate) => parseMoney(rate.taxa) === 0) && <div className={styles.r97RateReview} role="status"><strong>Confira taxas zeradas</strong><span>{rates.filter((rate) => parseMoney(rate.taxa) === 0).length} bairro(s) com valor R$ 0,00. Pode ser intencional; confira antes de publicar.</span><button type="button" onClick={() => { setSearch(""); setSearchOpen(true); setShowAllRates(true); }}>Revisar bairros</button></div>}
    {/* DFL-R98-MACRO-FINAL: filtro direto para bairros zerados. */}
    {!loading && <div className={styles.r98RateFilters} role="group" aria-label="Revisar taxas">
      <button type="button" aria-pressed={!onlyZeroRates} data-active={!onlyZeroRates} onClick={() => { setOnlyZeroRates(false); setShowAllRates(false); }}>Todos os bairros</button>
      <button type="button" aria-pressed={onlyZeroRates} data-active={onlyZeroRates} onClick={() => { setOnlyZeroRates(true); setShowAllRates(true); }}>Taxas zeradas ({rates.filter((item) => parseMoney(item.taxa) === 0).length})</button>
    </div>}
    <div className={styles.toolbar}>
      {(searchOpen || search)
        ? <label className={styles.searchBox}><Search size={15}/><input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar bairro" onBlur={() => !search && setSearchOpen(false)}/></label>
        : <button type="button" className={styles.searchTrigger} onClick={() => { haptic("step"); setSearchOpen(true); }}><Search size={15}/>Buscar bairro</button>}
      {search.trim() && <button type="button" className={styles.r93ClearSearch} onClick={() => { setSearch(""); setSearchOpen(false); }}>Limpar busca ({sorted.length})</button>}
    </div>

    {loading
      ? <div className={styles.empty}>Carregando tabela…</div>
      : <div className={styles.list}>
          {visibleRates.map((item) => {
            const editing = editingKey === item._key;
            return <div className={styles.row} data-editing={editing} key={item._key}>
              {editing
                ? <>
                    <input className={styles.name} value={String(item.nome ?? "")} onChange={(e) => updateRate(item._key, { nome: e.target.value })}/>
                    <div className={styles.rate}><b>R$</b><input inputMode="decimal" value={typeof item.taxa === "string" ? item.taxa : moneyDraft(item.taxa)} onChange={(e) => updateRate(item._key, { taxa: moneyTyping(e.target.value) })} onBlur={() => updateRate(item._key, { taxa: moneyDraft(item.taxa) })}/></div>
                    <div className={styles.rowActions}>
                      <button type="button" className={styles.done} onClick={() => { haptic("step"); setEditingKey(""); setRemoveConfirmKey(""); }}><Check size={14}/>Pronto</button>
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
          {!sorted.length && <div className={styles.empty}>Nenhum bairro encontrado.</div>}
        </div>}

    {!loading && !search.trim() && !onlyZeroRates && sorted.length > 8 && (
      <button
        type="button"
        className={styles.rateListToggle}
        onClick={() => { haptic("step"); setShowAllRates((value) => !value); }}
      >
        {showAllRates ? "Mostrar menos bairros" : `Ver todos os ${sorted.length} bairros`}
      </button>
    )}

    <details className={styles.add}>
      <summary className={styles.foldSummary}><div><span>NOVO BAIRRO</span><strong><MapPin size={16}/>Adicionar taxa</strong></div></summary>
      <div className={styles.addFields}>
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome do bairro"/>
        <div className={styles.rate}><b>R$</b><input inputMode="decimal" value={newFee} onChange={(e) => setNewFee(moneyTyping(e.target.value))} onBlur={() => setNewFee(moneyDraft(newFee))} placeholder="0,00"/></div>
        <button type="button" onClick={addRate}><Plus size={15}/>Adicionar</button>
      </div>
    </details>

    {message && <div className={styles.feedback}>{message}</div>}

    <button type="button" className={styles.save} disabled={saving || loading} onClick={() => void save()}>
      {saving ? "Publicando…" : <><Save size={15}/>{`Publicar alterações · ${money(parseMoney(defaultFee))} padrão`}</>}
    </button>
  </section>;
}
