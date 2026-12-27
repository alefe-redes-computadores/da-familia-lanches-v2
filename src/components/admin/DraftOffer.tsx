"use client";

import styles from "./DraftOffer.module.css";

/** Uma linha, só quando há o que recuperar. */
export function DraftOffer({ onRecover, onDiscard }: { onRecover: () => void; onDiscard: () => void }) {
  return (
    <div className={styles.offer} role="status">
      <span>Você tem alterações que não foram salvas.</span>
      <button type="button" onClick={onRecover}>Recuperar</button>
      <button type="button" data-quiet onClick={onDiscard}>Descartar</button>
    </div>
  );
}
