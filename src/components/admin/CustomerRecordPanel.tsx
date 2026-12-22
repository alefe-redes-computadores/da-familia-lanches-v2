"use client";

import { customerRecord } from "@/lib/adminInsights";
import type { AdminOrder } from "@/lib/adminOrders";
import styles from "./AdminInsights.module.css";

const brl = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const day = (value: number) => (value ? new Date(value).toLocaleDateString("pt-BR") : "—");

export function CustomerRecordPanel({ order, orders }: { order: AdminOrder; orders: AdminOrder[] }) {
  const record = customerRecord(order, orders.some((item) => item.id === order.id) ? orders : [order, ...orders]);
  if (!record) return null;
  return (
    <section className={styles.record} aria-label="Ficha do cliente">
      <dl>
        <div><dt>Pedidos</dt><dd>{record.orders}{record.cancelled ? <small> · {record.cancelled} cancelado{record.cancelled === 1 ? "" : "s"}</small> : null}</dd></div>
        <div><dt>Já comprou</dt><dd>{brl(record.spent)}</dd></div>
        <div><dt>Média</dt><dd>{record.finished ? brl(record.average) : "—"}</dd></div>
        <div><dt>Desde</dt><dd>{day(record.firstAt)}</dd></div>
      </dl>
      {record.favorites.length ? <p><b>Mais pede</b> {record.favorites.map((item) => `${item.quantity}× ${item.name}`).join(", ")}</p> : null}
      <p><b>Avisos por WhatsApp</b> {record.whatsappConsent ? "autorizados no último pedido" : "não autorizados no último pedido"}</p>
      <p className={styles.note}>Considera só os pedidos carregados no painel.</p>
    </section>
  );
}
