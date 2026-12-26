"use client";

/** Resumo do que vale nesta compra, editável. */
import { SlidersHorizontal, ChevronDown } from "lucide-react";
import styles from "@/components/layout/DFLAssist.module.css";
import { currency } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";

export function BaoContextBar({ model }: { model: ReturnType<typeof useBaoPlanCards> }) {
  const { turns, setDraft, inputRef, currentPlan, resetSimulation } = model;
  return <>
      {(() => {
        const ctx = turns[turns.length - 1]?.ctx, budget = currentPlan?.budget ?? ctx?.budget ?? null, people = currentPlan?.people ?? ctx?.people ?? null;
        const tastes = [...(ctx?.terms ?? []).map((term) => `com ${term}`), ...(ctx?.excluded ?? []).map((term) => `sem ${term}`)];
        if (budget === null && !people && !tastes.length) return null;
        const summary = [budget !== null ? currency(budget) : "", people ? (people === 1 ? "1 pessoa" : `${people} pessoas`) : "", tastes.length ? (tastes.length === 1 ? tastes[0] : `${tastes.length} preferências`) : ""].filter(Boolean).join(" · ");
        return <details className={styles.context}><summary><SlidersHorizontal size={18} aria-hidden="true" /><span><strong>Sua compra</strong><small>{summary}</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
          <div>{budget !== null && <p>Orçamento: {currency(budget)}</p>}{people ? <p>Pessoas: {people}</p> : null}{tastes.length > 0 && <p>Preferências: {tastes.join(", ")}</p>}
            <button type="button" className={styles.chip} onClick={() => { setDraft("até R$ "); inputRef.current?.focus(); }}>Alterar orçamento</button>
            <button type="button" className={styles.chip} onClick={resetSimulation}>Reiniciar simulação</button></div>
        </details>;
      })()}
    </>;
}
