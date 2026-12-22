"use client";

import { CalendarClock, ChefHat, ChevronRight, CirclePause, ClipboardList, DoorOpen, QrCode, Sparkles, Truck } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import type { AdminOrder } from "@/lib/adminOrders";
import { shiftClosing, type ShiftItem, type ShiftKey } from "@/lib/shiftClosing";
import styles from "./ShiftClosingCard.module.css";

const ICONS: Record<ShiftKey, typeof Truck> = { aceite: ClipboardList, preparo: ChefHat, entrega: Truck, pix: QrCode, agendados: CalendarClock, pausados: CirclePause, forcada: DoorOpen };

export function ShiftClosingCard({ pedidos, ready, stale, storeMode, onGo, onRetry }: { pedidos: AdminOrder[]; ready: boolean; stale: boolean; storeMode?: string; onGo: (tab: ShiftItem["tab"]) => void; onRetry: () => void }) {
  const { products, loading, error } = useCatalog();
  const { openOrders, items, hint } = shiftClosing({ orders: pedidos, pausedProducts: loading || error ? null : products.filter((p) => p.disponivel === false).length, storeMode });
  const state = !ready ? "unknown" : stale ? "stale" : openOrders ? "open" : "clear";
  const row = (item: ShiftItem) => {
    const Icon = ICONS[item.key];
    return <li key={item.key}><button type="button" onClick={() => onGo(item.tab)}><Icon size={20} aria-hidden="true" /><span>{item.label}</span><b>{item.count ?? (item.key === "pausados" ? "não confirmado" : "")}</b><ChevronRight size={18} aria-hidden="true" /></button></li>;
  };
  const open = items.filter((i) => i.group === "open"), watch = items.filter((i) => i.group === "watch");
  return <section className={styles.card} aria-labelledby="shift-title">
    <div className={styles.summary} data-state={state}>
      <h3 id="shift-title">Fechamento do turno</h3>
      <strong>{state === "unknown" ? "Pedidos não confirmados" : openOrders === 0 ? "Nenhum pedido em aberto" : openOrders === 1 ? "1 pedido em aberto" : `${openOrders} pedidos em aberto`}</strong>
      <p>{state === "unknown" ? "Sem confirmação da nuvem, não dá para fechar o turno." : state === "stale" ? "A conexão caiu: estes números podem estar desatualizados." : openOrders ? "Confira as pendências antes de encerrar." : "Os pedidos confirmados já foram encerrados."}</p>
      {(state === "unknown" || state === "stale") && <button type="button" onClick={onRetry}>Tentar de novo</button>}
    </div>
    {ready && <>
      {hint && <div className={styles.bao}><span><Sparkles size={18} aria-hidden="true" /> Bão</span><p>{hint}</p></div>}
      {open.length > 0 && <ul className={styles.open}>{open.map(row)}</ul>}
      {watch.length > 0 && <><h4>Para acompanhar</h4><ul className={styles.watch}>{watch.map(row)}</ul></>}
    </>}
  </section>;
}
