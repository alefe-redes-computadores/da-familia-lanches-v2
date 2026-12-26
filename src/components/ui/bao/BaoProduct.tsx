import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import styles from "./BaoProduct.module.css";

type Action = { label: ReactNode; onClick: () => void; aria: string };

/**
 * Autoridade única de apresentação de produto no Bão (AX48). O papel decide o peso, nunca o produto:
 * `feature` é a recomendação dominante; `alternative` fica subordinada (sem moldura, menor); `row` é linha
 * compacta de lista, montagem ou indisponibilidade.
 */
export function BaoProduct({ variant, lead, sub, media, kicker, title, notes, price, action, onOpen, openLabel, children }: {
  variant: "feature" | "alternative" | "row" | "item";
  /** Marca de seleção antes da foto (itens da simulação). */
  lead?: ReactNode;
  /** Segunda linha sob o preço (sobra, unidades). */
  sub?: ReactNode;
  media?: ReactNode;
  kicker?: ReactNode;
  title: ReactNode;
  notes?: ReactNode;
  price?: ReactNode;
  action?: Action;
  /** Linha inteira clicável (alternativa). `item` é a linha da simulação, com controles abaixo. */
  onOpen?: () => void;
  openLabel?: string;
  children?: ReactNode;
}) {
  const aside = variant === "alternative" || variant === "item";
  const body = <>
    {lead}
    {media ? <span className={styles.media}>{media}</span> : null}
    <span className={styles.copy}>{kicker ? <em className={styles.kicker}>{kicker}</em> : null}<strong>{title}</strong>{notes}{!aside && price ? <b>{price}</b> : null}</span>
    {aside ? <span className={styles.side}>{price ? <span><b>{price}</b>{sub ? <small>{sub}</small> : null}</span> : null}{onOpen ? <ChevronRight size={18} aria-hidden="true" /> : null}</span> : null}
  </>;
  if (variant === "alternative" && onOpen) return <button type="button" className={styles.product} data-variant={variant} data-media={media ? "true" : "false"} onClick={onOpen} aria-label={openLabel}>{body}</button>;
  return <div className={styles.product} data-variant={variant} data-media={media ? "true" : "false"} data-lead={lead ? "true" : undefined}>
    {body}
    {action ? <button type="button" className={styles.action} onClick={action.onClick} aria-label={action.aria}>{action.label}{variant === "feature" ? <ChevronRight size={18} aria-hidden="true" /> : null}</button> : null}
    {children}
  </div>;
}

/** Produto em coleção ou lado a lado: mesma foto, nome e preço; a ação é uma só. */
export function BaoTile({ media, title, price, note, action }: { media: ReactNode; title: ReactNode; price: ReactNode; note?: ReactNode; action: Action }) {
  return <button type="button" className={styles.tileCard} onClick={action.onClick} aria-label={action.aria}>
    <span className={styles.photo}>{media}</span>
    <strong>{title}</strong>
    <b>{price}</b>
    {note ? <small>{note}</small> : null}
    <span className={styles.go}>{action.label}<ChevronRight size={14} aria-hidden="true" /></span>
  </button>;
}
