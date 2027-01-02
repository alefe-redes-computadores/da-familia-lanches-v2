"use client";

import { useState, type ReactNode } from "react";
import { Check, ChevronRight } from "lucide-react";
import { BAO_ICON, baoIngredientIcon } from "./baoIcons";
import type { BaoResponse, BaoComparisonItem, BaoOption } from "@/lib/baoResponse";
import type { BaoSuggestion } from "@/lib/baoSuggestions";
import { BaoAnswer, BaoBox, BaoSection, BaoLeftover, BaoMoney } from "./BaoKit";
import { BaoProduct } from "./BaoProduct";
import { BaoSelect } from "./BaoSelect";
import { BaoIconTile } from "./BaoIcon";
import styles from "./BaoKit.module.css";
import productStyles from "./BaoProduct.module.css";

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
      notes={<><small>{response.alternative!.note}</small>{response.alternative!.delta ? <small className={productStyles.benefit} data-benefit>{response.alternative!.delta}</small> : null}</>} openLabel={`Ver ${other.name}`} onOpen={() => onOpen?.(response.alternative!.productId)} /></BaoSection>}
    {(response.info || response.caveat) && <div className={styles.info}>
      {response.info && <ul data-tiles={response.info.every((row) => row.ok) || undefined}>{response.info.map((row) => { const Icon = BAO_ICON[row.icon]; return <li key={row.title}><BaoIconTile icon={Icon} />
        <span><strong>{row.title}</strong>{row.detail ? <small>{row.detail}</small> : null}</span>{row.value ? <b>{row.value}</b> : row.ok ? <Check className={styles.ok} size={18} aria-label="Aceito" /> : null}</li>; })}</ul>}
      {response.caveat && <p><BAO_ICON.info size={16} aria-hidden="true" />{response.caveat}</p>}
    </div>}
    {response.primaryAction && (response.primaryAction.href ? <a className={styles.primary} href={response.primaryAction.href} target="_blank" rel="noopener noreferrer">{response.primaryAction.label}<ChevronRight size={18} aria-hidden="true" /></a>
      : onAction && <button type="button" className={response.primaryAction.quiet ? styles.secondary : styles.primary} onClick={() => onAction(response.primaryAction!)}>{response.primaryAction.label}<ChevronRight size={18} aria-hidden="true" /></button>)}
    {response.comparison && (!featured || comparing) && <Comparison criteria={response.comparison.criteria} media={media} onOpen={onOpen} />}
    {(response.options || response.money) && <BaoBox>
      {response.options && <BaoSelect legend={response.optionsLabel ?? "Escolha uma opção"} name={`bao-${response.options.map((item) => item.key).join("-")}`} value={response.selected}
        onChange={onChoose ? (key) => onChoose(response.options!.find((item) => item.key === key)!) : undefined}
        options={response.options.map((option) => ({ key: option.key, label: option.label, detail: option.detail, price: option.price === null ? null : money(option.price), plain: option.price === null,
          media: option.productId ? media?.(option.productId) : undefined, icon: option.productId ? BAO_ICON.drink : BAO_ICON.none }))} />}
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
    {criteria.length > 1 && <BaoSelect legend="Comparar por" name={`bao-criteria-${criteria.map((item) => item.key).join("-")}`} value={current.key} onChange={setSelected}
      options={criteria.map((item) => ({ key: item.key, label: item.label, detail: item.hint, icon: BAO_ICON[item.key === "economy" ? "budget" : baoIngredientIcon(item.label)] }))} />}
    <ul className={styles.compare} data-bao-comparison>{current.items.map((item) => <li key={item.productId}>
      <BaoProduct variant="alternative" media={media?.(item.productId)} kicker={item.tag} title={item.name} notes={item.note ? <small>{item.note}</small> : null}
        price={money(item.price)} sub={leftover(item)} openLabel={`Ver ${item.name}, ${money(item.price)}`} onOpen={() => onOpen?.(item.productId)} />
    </li>)}</ul>
    <p className={styles.verdict} role="status">{current.verdict}</p>
  </>;
}
