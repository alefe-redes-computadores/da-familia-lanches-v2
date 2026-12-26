"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import styles from "./BaoOpportunity.module.css";

/** Cartão dourado dos desenhos B01/B05: o que aconteceu, por que importa e uma ação. */
export function BaoOpportunity({ tag, headline, text, action }: { tag: string; headline: string; text: string; action: { label: string; onClick: () => void } }) {
  return <section className={styles.opportunity} aria-label={tag}>
    <span className={styles.tag}><Sparkles size={18} aria-hidden="true" />{tag}</span>
    <h4>{headline}</h4>
    <p>{text}</p>
    <button type="button" onClick={action.onClick}>{action.label}<ArrowRight size={18} aria-hidden="true" /></button>
  </section>;
}
