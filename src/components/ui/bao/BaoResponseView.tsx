"use client";

import { useState, type ReactNode } from "react";
import { Banknote, CalendarDays, Check, ChevronRight, CreditCard, Info, MapPin, QrCode, ShoppingBag, X } from "lucide-react";
import type { BaoResponse, BaoComparisonItem, BaoOption } from "@/lib/baoResponse";
import type { BaoSuggestion } from "@/lib/baoSuggestions";
import { BaoAnswer, BaoBox, BaoSection, BaoLeftover, BaoMoney } from "./BaoKit";
import { BaoProduct } from "./BaoProduct";
import styles from "./BaoKit.module.css";

const ICON = { pix: QrCode, card: CreditCard, cash: Banknote, calendar: CalendarDays, pin: MapPin, bag: ShoppingBag, check: Check } as const;
const rich = (text: BaoResponse["explanation"]) => Array.isArray(text) ? text.map((part, index) => typeof part === "string" ? part : <strong key={index}>{part.strong}</strong>) : text;
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Desenha um `BaoResponse`: conclusão, comparação com critérios, conta e ações. Cada parte só aparece se existir. */
export function BaoResponseView({ response, primary, lookup, media, onOpen, onAction, onChoose }: {
  onChoose?: (option: BaoOption) => void;
  response: BaoResponse;
  /** Cartão do produto em destaque (`response.primary`). */
  primary?: ReactNode;
  /** Nome e preço atuais dos produtos citados. */
  lookup?: (productId: string) => { name: string; price: number } | undefined;
  media?: (productId: string) => ReactNode;
  onOpen?: (productId: string) => void;
  onAction?: (action: BaoSuggestion) => void;
}) {
  const [comparing, setComparing] = useState(false);
  const featured = response.feature && lookup?.(response.feature.productId), other = response.alternative && lookup?.(response.alternative.productId);
  return <>
    <BaoAnswer title={response.conclusion} lead={rich(response.explanation)} />
    {primary}
    {featured && <BaoProduct variant="feature" media={media?.(response.feature!.productId)} kicker={response.feature!.kicker} title={featured.name} price={money(featured.price)}
      notes={response.feature!.summary ? <small>{response.feature!.summary}</small> : null}
      action={{ label: "Personalizar lanche", onClick: () => onOpen?.(response.feature!.productId), aria: `Abrir detalhes de ${featured.name}` }} />}
    {other && <BaoSection title={response.alternative!.title}><BaoProduct variant="alternative" media={media?.(response.alternative!.productId)} title={other.name} price={money(other.price)}
      notes={<small>{response.alternative!.note}{response.alternative!.delta ? <><br />{response.alternative!.delta}</> : null}</small>} openLabel={`Ver ${other.name}`} onOpen={() => onOpen?.(response.alternative!.productId)} /></BaoSection>}
    {(response.info || response.caveat) && <div className={styles.info}>
      {response.info && <ul data-tiles={response.info.every((row) => row.ok) || undefined}>{response.info.map((row) => { const Icon = ICON[row.icon]; return <li key={row.title}><span className={styles.tile}><Icon size={20} aria-hidden="true" /></span>
        <span><strong>{row.title}</strong>{row.detail ? <small>{row.detail}</small> : null}</span>{row.value ? <b>{row.value}</b> : row.ok ? <Check className={styles.ok} size={18} aria-label="Aceito" /> : null}</li>; })}</ul>}
      {response.caveat && <p><Info size={16} aria-hidden="true" />{response.caveat}</p>}
    </div>}
    {response.primaryAction && (response.primaryAction.href ? <a className={styles.primary} href={response.primaryAction.href} target="_blank" rel="noopener noreferrer">{response.primaryAction.label}<ChevronRight size={18} aria-hidden="true" /></a>
      : onAction && <button type="button" className={response.primaryAction.quiet ? styles.secondary : styles.primary} onClick={() => onAction(response.primaryAction!)}>{response.primaryAction.label}<ChevronRight size={18} aria-hidden="true" /></button>)}
    {response.comparison && (!featured || comparing) && <Comparison criteria={response.comparison.criteria} media={media} onOpen={onOpen} />}
    {(response.options || response.money) && <BaoBox>
      {response.options && <fieldset className={styles.options}><legend>Escolha a bebida</legend>{response.options.map((option) => <label key={option.key}>
        <input type="radio" name={`bao-${response.options!.map((item) => item.key).join("-")}`} checked={option.key === response.selected} disabled={!onChoose} onChange={() => onChoose?.(option)} />
        <span className={styles.optionPhoto}>{option.productId ? media?.(option.productId) : <X size={18} aria-hidden="true" />}</span>
        <span><strong>{option.label}</strong>{option.detail ? <small>{option.detail}</small> : null}</span>
        {option.price !== null ? <b>{money(option.price)}</b> : <b />}
        <Check className={styles.mark} size={18} aria-hidden="true" />
      </label>)}</fieldset>}
      {response.money && <BaoMoney lines={response.money.lines.map((line) => ({ ...line, value: money(line.value) }))} />}
      {response.money?.leftover && <BaoLeftover label={response.money.leftover.label} value={money(response.money.leftover.value)} used={response.money.leftover.used} />}
    </BaoBox>}
    {response.actions.length > 0 && onAction && <div className={styles.actions} role="group" aria-label="Para continuar">{response.actions.map((action) => <button type="button" key={action.key} aria-expanded={action.key === "compare" ? comparing : undefined} onClick={() => action.key === "compare" ? setComparing((value) => !value) : onAction(action)}>{action.label}<ChevronRight size={15} aria-hidden="true" /></button>)}</div>}
    {response.notice && <p className={styles.notice}>{response.notice}</p>}
  </>;
}

function Comparison({ criteria, media, onOpen }: { criteria: NonNullable<BaoResponse["comparison"]>["criteria"]; media?: (productId: string) => ReactNode; onOpen?: (productId: string) => void }) {
  const [selected, setSelected] = useState(criteria[0]?.key);
  const current = criteria.find((item) => item.key === selected) ?? criteria[0];
  if (!current) return null;
  const leftover = (item: BaoComparisonItem) => item.leftover === null ? null : item.leftover >= 0 ? `Sobra ${money(item.leftover)}` : `Passa ${money(-item.leftover)}`;
  return <>
    {criteria.length > 1 && <div className={styles.criteria} role="group" aria-label="Comparar por">{criteria.map((item) => <button type="button" key={item.key} aria-pressed={item.key === current.key} onClick={() => setSelected(item.key)}>{item.label}</button>)}</div>}
    <ul className={styles.compare} data-bao-comparison>{current.items.map((item) => <li key={item.productId}>
      <button type="button" onClick={() => onOpen?.(item.productId)} aria-label={`Ver ${item.name}, ${money(item.price)}`}>
        <span className={styles.media}>{media?.(item.productId)}</span>
        <span className={styles.copy}>{item.tag ? <em>{item.tag}</em> : null}<strong>{item.name}</strong>{item.note ? <small>{item.note}</small> : null}</span>
        <span className={styles.value}><b>{money(item.price)}</b>{item.leftover !== null ? <small>{leftover(item)}</small> : null}</span>
        <ChevronRight className={styles.chevron} size={18} aria-hidden="true" />
      </button></li>)}</ul>
    <p className={styles.verdict} role="status">{current.verdict}</p>
  </>;
}
