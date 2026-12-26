"use client";

/** Composição da conversa. */
import { ShoppingBag, ChevronRight } from "lucide-react";
import styles from "@/components/layout/DFLAssist.module.css";
import { currency } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";
import { BaoTurn } from "@/components/layout/bao-chat/BaoTurn";

import { BaoContextBar } from "@/components/layout/bao-chat/BaoContextBar";
import { BaoHome } from "@/components/layout/bao-chat/BaoHome";
import { BaoComposer } from "@/components/layout/bao-chat/BaoComposer";

export function BaoConversationView({ model: m }: { model: ReturnType<typeof useBaoPlanCards> }) {
  const { cartTotal, cartUnits, turns, bodyRef, rememberScroll, discarded, undoRestart, onOpenCart } = m;
  // Só a última pergunta sobre pedido mostra o estado ao vivo; as anteriores não repetem dados que podem ter mudado.
  // O aviso de alergia aparece uma única vez na conversa, na primeira resposta em que faz sentido.
  return <>
    <BaoContextBar model={m} />
    <div className={styles.body} aria-label="Conversa com o Bão" ref={bodyRef} onScroll={rememberScroll}>
      {turns.length === 0 && discarded && <div className={styles.undo} role="status"><span>Conversa apagada.</span><button type="button" onClick={undoRestart}>Desfazer</button></div>}
      {cartUnits > 0 && <button type="button" className={styles.bag} onClick={onOpenCart}><ShoppingBag size={18} aria-hidden="true" /><span>Sua sacola · {cartUnits === 1 ? "1 item" : `${cartUnits} itens`}</span><b>{currency(cartTotal)}</b><ChevronRight size={18} aria-hidden="true" /></button>}

      <BaoHome model={m} />

      {turns.map((turn, index) => <BaoTurn key={turn.id} model={m} turn={turn} index={index} />)}
    </div>
    <BaoComposer model={m} />
  </>;
}
