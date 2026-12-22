"use client";

import { ChevronRight, CircleCheck } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import type { AdminOrder } from "@/lib/adminOrders";
import { shiftClosing, type ShiftItem } from "@/lib/shiftClosing";
import styles from "./ShiftClosingCard.module.css";

export function ShiftClosingCard({ pedidos, storeMode, onGo }: { pedidos: AdminOrder[]; storeMode?: string; onGo: (tab: ShiftItem["tab"]) => void }) {
  const { products } = useCatalog();
  const items = shiftClosing({ orders: pedidos, pausedProducts: products.filter((p) => p.disponivel === false).length, storeMode });
  const open = items.filter((i) => i.blocking).length;
  return <section className={styles.card} aria-labelledby="shift-title">
    <h3 id="shift-title">Fechar o turno</h3>
    <p data-ready={!open}>{open ? "Resolva o que está em aberto antes de fechar." : <><CircleCheck size={18} aria-hidden="true" /> Nenhum pedido em aberto.</>}</p>
    {items.length > 0 && <ul>{items.map((item) => <li key={item.key}><button type="button" data-blocking={item.blocking} onClick={() => onGo(item.tab)}><span>{item.label}</span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>}
  </section>;
}
