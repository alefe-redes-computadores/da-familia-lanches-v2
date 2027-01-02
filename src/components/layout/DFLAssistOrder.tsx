"use client";
import { useState } from "react";
import { Ban, CircleAlert, CircleCheck, ReceiptText, Truck } from "lucide-react";
import type { BaoOrderCard, BaoOrderQuestion } from "@/lib/baoOrderStatus";
import styles from "./DFLAssistOrder.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const TABS = [["status", "Andamento"], ["details", "Detalhes"], ["payment", "Pagamento"]] as const;

/** Prancha ER12: a mesma estrutura responde andamento, itens e pagamento do pedido real. */
export function BaoOrderCardView({ card, first }: { card: BaoOrderCard; first: BaoOrderQuestion["kind"] }) {
  const [tab, setTab] = useState<BaoOrderQuestion["kind"]>(first);
  const Icon = card.state === "cancelled" ? Ban : card.state === "done" ? CircleCheck : Truck;
  return <div className={styles.wrap}>
    <div className={styles.tabs} role="group" aria-label="O que ver do pedido">{TABS.map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
    <div className={styles.card}>
      <div className={styles.head}><b>Pedido #{card.code}</b><ReceiptText size={18} aria-hidden="true" /></div>
      {tab === "status" && <div className={styles.state} data-state={card.state}><Icon size={20} aria-hidden="true" /><div><strong>{card.status}</strong>{card.updated && <small>{card.updated}</small>}</div></div>}
      {tab === "details" && !card.items.length && card.total === null && <p className={styles.none}>Os itens deste pedido não estão disponíveis aqui. Veja em Meus Pedidos.</p>}
      {tab === "details" && <dl className={styles.lines}>
        {card.items.map((item, index) => <div key={index}><dt>{item.quantity}× {item.name}</dt><dd>{item.total === null ? "" : money(item.total)}</dd></div>)}
        {card.fee !== null && <div><dt>Entrega</dt><dd>{card.fee ? money(card.fee) : "Grátis"}</dd></div>}
        {card.discount !== null && <div><dt>Desconto</dt><dd>- {money(card.discount)}</dd></div>}
        {card.total !== null && <div className={styles.total}><dt>Total</dt><dd>{money(card.total)}</dd></div>}
      </dl>}
      {tab === "payment" && <><div className={styles.state} data-state={card.payment.ok ? "done" : "active"}>{card.payment.ok ? <CircleCheck size={20} aria-hidden="true" /> : <CircleAlert size={20} aria-hidden="true" />}<div><strong>{card.payment.title}</strong><small>{card.payment.detail}</small></div></div>{card.total !== null && <p className={styles.amount}>{money(card.total)}</p>}</>}
    </div>
  </div>;
}
