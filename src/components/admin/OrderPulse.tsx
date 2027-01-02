"use client";
import { ChevronRight, TriangleAlert } from "lucide-react";
import type { StageFocus } from "@/lib/adminOrderStageFocus";
import styles from "./OrderPulse.module.css";

type Stage = "pendentes" | "producao" | "prontos" | "rota";
type Props = {
  counts: Record<Stage, number> & { attention: number };
  active: StageFocus;
  /** pedido mais antigo que pede ação, quando existe */
  priority: { name: string; age: string } | null;
  calm: string;
  onStage: (tab: "cozinha" | "expedicao", focus: StageFocus) => void;
  onPriority: () => void;
};

const STAGES: Array<[Stage, "cozinha" | "expedicao", string]> = [
  ["pendentes", "cozinha", "Novos"],
  ["producao", "cozinha", "Preparo"],
  ["prontos", "expedicao", "Prontos"],
  ["rota", "expedicao", "Em rota"],
];

/** Topo da fila: o que pede ação e quanto há em cada etapa, num único controle. */
export function OrderPulse({ counts, active, priority, calm, onStage, onPriority }: Props) {
  const total = counts.pendentes + counts.producao + counts.prontos + counts.rota;
  return (
    <section className={styles.pulse} aria-label="Agora na operação">
      {counts.attention > 0 ? (
        <button type="button" className={styles.alert} onClick={onPriority} disabled={!priority}>
          <TriangleAlert size={18} aria-hidden="true" />
          <span>
            <b>{counts.attention} {counts.attention === 1 ? "pedido precisa" : "pedidos precisam"} de ação</b>
            {priority && <small>{priority.name} · {priority.age}</small>}
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      ) : total === 0 ? <p className={styles.calm}>Fila zerada · {calm}</p> : null}
      <div className={styles.stages} role="group" aria-label="Filtrar pedidos por etapa">
        {STAGES.map(([key, tab, label]) => (
          <button key={key} type="button" data-stage={key} aria-pressed={active === key} onClick={() => onStage(tab, active === key ? "all" : key)}>
            <b>{counts[key]}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
