"use client";

import { simulateLoyalty, type LoyaltyRule } from "@/lib/adminInsights";
import { validateRewardDraft } from "@/lib/rewardConfigDraft";
import type { AdminOrder } from "@/lib/adminOrders";
import styles from "./AdminInsights.module.css";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
type Draft = Parameters<typeof validateRewardDraft>[0];

export function LoyaltySimulationPanel({ orders, saved, draft }: { orders: AdminOrder[]; saved: LoyaltyRule | null; draft: Draft }) {
  const valid = validateRewardDraft(draft);
  if (!valid.ok) return null;
  const next = simulateLoyalty(orders, { ...valid.value, discountType: draft.discountType });
  const current = saved ? simulateLoyalty(orders, saved) : null;
  const rows: [string, (s: typeof next) => string][] = [
    ["Clientes que ganhariam", (s) => String(s.rewardedCustomers)],
    ["Benefícios", (s) => String(s.rewards)],
    ["A um pedido de ganhar", (s) => String(s.oneAway)],
    ["Custo estimado", (s) => brl(s.estimatedCost)],
  ];
  return (
    <details data-dfl-fold="" className={styles.fold}>
      <summary><strong>Simular esta regra</strong><span>{next.finishedOrders ? `${next.rewards} benefício${next.rewards === 1 ? "" : "s"} · ${brl(next.estimatedCost)}` : "sem pedidos finalizados"}</span></summary>
      {next.finishedOrders ? (
        <table className={styles.table}>
          <thead><tr><th scope="col"><span className={styles.sr}>Indicador</span></th>{current && <th scope="col">Regra salva</th>}<th scope="col">Nesta tela</th></tr></thead>
          <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{current && <td>{value(current)}</td>}<td>{value(next)}</td></tr>)}</tbody>
        </table>
      ) : null}
      <p className={styles.note}>
        Conta sobre {next.finishedOrders} pedido{next.finishedOrders === 1 ? " finalizado carregado" : "s finalizados carregados"} no painel, não todo o histórico
        {next.withoutAccount ? `; ${next.withoutAccount} sem conta não acumulam` : ""}. Simular não muda nada.
      </p>
    </details>
  );
}
