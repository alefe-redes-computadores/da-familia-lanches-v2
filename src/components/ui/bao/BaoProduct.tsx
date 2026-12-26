import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import styles from "./BaoProduct.module.css";

type Action = { label: ReactNode; onClick: () => void; aria: string };

/**
 * Autoridade única de apresentação de produto no Bão (AX48). O papel decide o peso, nunca o produto:
 * `feature` é a recomendação dominante; `alternative` fica subordinada (sem moldura, menor); `row` é linha
 * compacta de lista, montagem ou indisponibilidade.
 */
export function BaoProduct({ variant, media, kicker, title, notes, price, action, onOpen, openLabel, children }: {
  variant: "feature" | "alternative" | "row";
  media?: ReactNode;
  kicker?: ReactNode;
  title: ReactNode;
  notes?: ReactNode;
  price?: ReactNode;
  action?: Action;
  /** Linha inteira clicável (alternativa). */
  onOpen?: () => void;
  openLabel?: string;
  children?: ReactNode;
}) {
  const body = <>
    {media ? <span className={styles.media}>{media}</span> : null}
    <span className={styles.copy}>{kicker ? <em>{kicker}</em> : null}<strong>{title}</strong>{notes}{variant !== "alternative" && price ? <b>{price}</b> : null}</span>
    {variant === "alternative" ? <span className={styles.side}>{price ? <b>{price}</b> : null}{onOpen ? <ChevronRight size={18} aria-hidden="true" /> : null}</span> : null}
  </>;
  if (variant === "alternative" && onOpen) return <button type="button" className={styles.product} data-variant={variant} data-media={media ? "true" : "false"} onClick={onOpen} aria-label={openLabel}>{body}</button>;
  return <div className={styles.product} data-variant={variant} data-media={media ? "true" : "false"}>
    {body}
    {action ? <button type="button" className={styles.action} onClick={action.onClick} aria-label={action.aria}>{action.label}{variant === "feature" ? <ChevronRight size={18} aria-hidden="true" /> : null}</button> : null}
    {children}
  </div>;
}
