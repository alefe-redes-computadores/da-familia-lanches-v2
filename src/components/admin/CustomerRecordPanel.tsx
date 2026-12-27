"use client";

import { useState } from "react";
import { loadCustomerOrders } from "@/lib/adminCustomerHistory";
import { customerRecord } from "@/lib/adminInsights";
import type { AdminOrder } from "@/lib/adminOrders";
import styles from "./AdminInsights.module.css";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (value: number) => (value ? new Date(value).toLocaleDateString("pt-BR") : "—");

export function CustomerRecordPanel({ order, orders }: { order: AdminOrder; orders: AdminOrder[] }) {
  const [full, setFull] = useState<{ id: string; orders: AdminOrder[]; complete: boolean } | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const mine = full?.id === order.id ? full : null;
  const known = new Map([...(mine?.orders ?? []), ...orders].map((item) => [item.id, item]));
  known.set(order.id, known.get(order.id) ?? order);
  const record = customerRecord(order, [...known.values()]);
  const load = async () => {
    setState("loading");
    try { setFull({ id: order.id, ...(await loadCustomerOrders(order)) }); setState("idle"); }
    catch (error) { console.error(error); setState("error"); }
  };
  if (!record) return null;
  return (
    <section className={styles.record} aria-label="Ficha do cliente">
      <dl>
        <div><dt>Pedidos</dt><dd>{record.orders}<small> · {[[record.finished, "finalizado", "finalizados"], [record.orders - record.finished - record.cancelled, "em aberto", "em aberto"], [record.cancelled, "cancelado", "cancelados"]].filter(([n]) => Number(n) > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(", ")}</small></dd></div>
        <div><dt>Comprado em finalizados</dt><dd>{brl(record.spent)}</dd></div>
        <div><dt>Média</dt><dd>{record.finished ? brl(record.average) : "—"}</dd></div>
        <div><dt>Desde</dt><dd>{day(record.firstAt)}</dd></div>
      </dl>
      {record.favorites.length ? <p><b>Mais pede</b> {record.favorites.map((item) => `${item.quantity}× ${item.name}`).join(", ")}</p> : null}
      <p><b>Avisos por WhatsApp</b> {record.whatsappConsent ? "autorizados no último pedido" : "não autorizados no último pedido"}</p>
      <p className={styles.note}>{mine ? (mine.complete ? "Histórico completo desta conta e telefone." : "Mostrando parte: este cliente tem mais de 200 pedidos.") : "Considera só os pedidos carregados no painel."} Em aberto e cancelados não entram no valor comprado.</p>
      {!mine && <button type="button" className={styles.loadAll} disabled={state === "loading"} onClick={() => void load()}>{state === "loading" ? "Buscando…" : "Ver histórico completo"}</button>}
      {state === "error" && <p className={styles.note} role="alert">Não consegui buscar agora. Os números acima são só dos pedidos carregados.</p>}
    </section>
  );
}
