"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Sparkles, Trash2 } from "lucide-react";
import { AdminChoiceSelect } from "./ui/AdminChoiceSelect";
import { isBaseProduct, missingSuggestions, suggestComboComponents } from "@/lib/comboSuggest";
import styles from "./ComboComponentsEditor.module.css";

export type ComboComponentDraft = { productId: string; quantity: number; note: string };
type EditorProduct = { id: string; name: string; category?: string; disponivel?: boolean; bundleItems?: ReadonlyArray<unknown> | null };
type EditorCategory = { id: string; label: string };

const MAX_QTY = 30;

/** Quantidade: deixa apagar e digitar livremente; valida ao sair do campo. */
function QuantityStepper({ value, label, onChange }: { value: number; label: string; onChange: (next: number) => void }) {
  const [text, setText] = useState(String(value));
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setText(String(value)); }, [value]);
  const clamp = (n: number) => Math.min(Math.max(Math.trunc(n) || 1, 1), MAX_QTY);
  const type = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 2);
    setText(digits);
    const parsed = Number(digits);
    if (digits && parsed >= 1) onChange(clamp(parsed));
  };
  const finish = () => { editing.current = false; setText(String(value)); };
  return <div className={styles.stepper} role="group" aria-label={label}>
    <button type="button" aria-label="Diminuir quantidade" disabled={value <= 1} onClick={() => onChange(clamp(value - 1))}><Minus size={18} aria-hidden="true" /></button>
    <input inputMode="numeric" pattern="[0-9]*" aria-label={label} value={text} onFocus={(event) => { editing.current = true; event.currentTarget.select(); }} onChange={(event) => type(event.target.value)} onBlur={finish} />
    <button type="button" aria-label="Aumentar quantidade" disabled={value >= MAX_QTY} onClick={() => onChange(clamp(value + 1))}><Plus size={18} aria-hidden="true" /></button>
  </div>;
}

export function ComboComponentsEditor({ selfId, name, description, ingredients, items, products, categories, onChange }: {
  selfId: string;
  name: string;
  description: string;
  ingredients: string;
  items: ComboComponentDraft[];
  products: ReadonlyArray<EditorProduct>;
  categories: ReadonlyArray<EditorCategory>;
  onChange: (items: ComboComponentDraft[]) => void;
}) {
  const options = useMemo(() => {
    const label = (id?: string) => categories.find((category) => category.id === id)?.label ?? "Outros";
    const rows = products.filter((product) => product.id !== selfId);
    const order = (id?: string) => { const index = categories.findIndex((category) => category.id === id); return index < 0 ? 999 : index; };
    const base = rows.filter(isBaseProduct).sort((a, b) => order(a.category) - order(b.category));
    const active = base.filter((product) => product.disponivel !== false).map((product) => ({ value: product.id, label: product.name, group: label(product.category) }));
    const paused = base.filter((product) => product.disponivel === false).map((product) => ({ value: product.id, label: `${product.name} · pausado`, group: "Pausados" }));
    const combos = rows.filter((product) => !isBaseProduct(product)).map((product) => ({ value: product.id, label: `${product.name}${product.disponivel === false ? " · pausado" : ""}`, group: "Combos e promoções" }));
    return [...active, ...paused, ...combos];
  }, [products, categories, selfId]);

  const suggestion = useMemo(() => suggestComboComponents({ id: selfId, name, description, ingredients }, products), [selfId, name, description, ingredients, products]);
  const pending = useMemo(() => missingSuggestions(suggestion, items), [suggestion, items]);

  const update = (index: number, patch: Partial<ComboComponentDraft>) => onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const statusOf = (item: ComboComponentDraft): string | null => {
    if (!item.productId) return "Escolha o produto";
    const linked = products.find((product) => product.id === item.productId);
    if (!linked) return "Produto não encontrado";
    if (linked.id === selfId) return "Um combo não pode conter ele mesmo";
    if (linked.disponivel === false) return "Este produto está pausado";
    if (!isBaseProduct(linked)) return "Este item já é um combo";
    return null;
  };

  return <section className={styles.root} aria-label="O que vem no combo">
    <header className={styles.head}>
      <div><strong>O que vem no combo</strong><small>Os produtos que saem juntos. Ingredientes (pão, bacon…) ficam no campo acima.</small></div>
    </header>
    {pending.length > 0 && <div className={styles.suggest} role="status">
      <Sparkles size={18} aria-hidden="true" />
      <p>{suggestion.source === "nome" ? "Pelo nome" : "Pela descrição"}, este combo leva <b>{pending.map((item) => `${item.quantity}× ${item.name}`).join(" · ")}</b>.</p>
      <button type="button" onClick={() => {
        const kept = items.filter((item) => item.productId);
        onChange([...kept, ...pending.map((item) => ({ productId: item.productId, quantity: item.quantity, note: "" }))]);
      }}>Usar sugestão</button>
    </div>}
    {pending.length === 0 && items.length === 0 && suggestion.unmatched.length > 0 && <p className={styles.hint}>Não reconheci “{suggestion.unmatched[0]}”. Adicione manualmente abaixo.</p>}
    {items.length === 0 ? <p className={styles.empty}>Nenhum produto vinculado ainda.</p> : <ul className={styles.list}>
      {items.map((item, index) => {
        const problem = statusOf(item);
        return <li key={`${item.productId || "novo"}-${index}`} className={styles.row} data-problem={problem ? "true" : "false"}>
          <AdminChoiceSelect label="Produto" value={item.productId} searchable searchPlaceholder="Buscar lanche ou bebida" options={options} onChange={(productId) => update(index, { productId })} />
          <div className={styles.controls}>
            <QuantityStepper value={item.quantity} label={`Quantidade de ${products.find((p) => p.id === item.productId)?.name ?? "produto"}`} onChange={(quantity) => update(index, { quantity })} />
            <button type="button" className={styles.remove} onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 size={17} aria-hidden="true" /><span>Remover</span></button>
          </div>
          <label className={styles.note}><span>Observação (opcional)</span><input value={item.note} placeholder="Ex.: brinde" maxLength={60} onChange={(event) => update(index, { note: event.target.value })} /></label>
          {problem && <p className={styles.problem} role="alert">{problem}</p>}
        </li>;
      })}
    </ul>}
    <button type="button" className={styles.add} onClick={() => onChange([...items, { productId: "", quantity: 1, note: "" }])}><Plus size={18} aria-hidden="true" />Adicionar produto</button>
  </section>;
}
