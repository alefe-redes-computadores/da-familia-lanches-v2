"use client";

/** Resumo do que vale nesta compra, editável. */
import { SlidersHorizontal, ChevronDown, X } from "lucide-react";
import { DflContextAction } from "@/components/ui/DflButton";
import styles from "@/components/layout/DFLAssist.module.css";
import { currency } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";

export function BaoContextBar({ model }: { model: ReturnType<typeof useBaoPlanCards> }) {
  const { turns, setDraft, inputRef, currentPlan, resetSimulation, addTurn } = model;
  return <>
      {(() => {
        const ctx = turns[turns.length - 1]?.ctx, budget = currentPlan?.budget ?? ctx?.budget ?? null, people = currentPlan?.people ?? ctx?.people ?? null;
        const tastes = [...(ctx?.terms ?? []).map((term) => `com ${term}`), ...(ctx?.excluded ?? []).map((term) => `sem ${term}`)];
        if (budget === null && !people && !tastes.length && !ctx?.comboOnly) return null;
        const combo = Boolean(ctx?.comboOnly);
        const summary = [combo ? "Só combos" : "", budget !== null ? `até ${currency(budget)}` : "", people ? (people === 1 ? "1 pessoa" : `${people} pessoas`) : "", tastes.length ? (tastes.length === 1 ? tastes[0] : `${tastes.length} preferências`) : ""].filter(Boolean).join(" · ");
        return <details className={styles.context}><summary><SlidersHorizontal size={18} aria-hidden="true" /><span><strong>Sua compra</strong><small>{summary}</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
          <div>{combo && <p>Só combos <DflContextAction compact icon={X} onClick={() => addTurn("sem combo")}>Ver lanches também</DflContextAction></p>}{budget !== null && <p>Orçamento: {currency(budget)} <DflContextAction compact icon={X} onClick={() => addTurn("sem limite")}>Tirar o limite</DflContextAction></p>}{people ? <p>Pessoas: {people}</p> : null}{(ctx?.terms ?? []).map((term) => <p key={`com-${term}`}>Com {term} <DflContextAction compact icon={X} onClick={() => addTurn(`tanto faz ${term}`)}>Não precisa</DflContextAction></p>)}{(ctx?.excluded ?? []).map((term) => <p key={`sem-${term}`}>Sem {term} <DflContextAction compact icon={X} onClick={() => addTurn(`pode colocar ${term}`)}>Pode ter</DflContextAction></p>)}
            <button type="button" className={styles.chip} onClick={() => { setDraft("até R$ "); inputRef.current?.focus(); }}>Alterar orçamento</button>
            <button type="button" className={styles.chip} onClick={resetSimulation}>Reiniciar simulação</button></div>
        </details>;
      })()}
    </>;
}
