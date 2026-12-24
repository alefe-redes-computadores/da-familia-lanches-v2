"use client";

import { createRoot } from "react-dom/client";
import { ModalBase } from "@/components/ui/ModalBase";
import styles from "./confirmAction.module.css";

/** Confirmação da casa no lugar da janela do navegador: mesma pergunta, com foco preso, Esc e botões claros. */
export function confirmAction({ title, text, confirm }: { title: string; text: string; confirm: string }): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const answer = (value: boolean) => { resolve(value); queueMicrotask(() => { root.unmount(); host.remove(); }); };
    root.render(<ModalBase title={title} tone="dark" surface="dark" onClose={() => answer(false)}>
      <div className={styles.body}>
        <p>{text}</p>
        <button type="button" className={styles.confirm} onClick={() => answer(true)}>{confirm}</button>
        <button type="button" className={styles.cancel} onClick={() => answer(false)}>Cancelar</button>
      </div>
    </ModalBase>);
  });
}
