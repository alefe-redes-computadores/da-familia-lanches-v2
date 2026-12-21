import type { Metadata } from "next";
import Link from "next/link";
import { MapPinOff, UtensilsCrossed } from "lucide-react";
import { NotFoundAssistButton } from "./NotFoundAssistButton";
import styles from "./not-found.module.css";

export const metadata: Metadata = { title: "Página não encontrada | Da Família Lanches", robots: { index: false } };

export default function NotFound() {
  return (
    <main className={styles.wrap}>
      <section className={styles.card} aria-labelledby="nf-title">
        <span className={styles.brand}>DA FAMÍLIA LANCHES</span>
        <p className={styles.code} aria-hidden="true">404</p>
        <span className={styles.icon} aria-hidden="true"><MapPinOff size={28} /></span>
        <h1 id="nf-title">Uai, pegamos a estrada errada!</h1>
        <p>Essa página não existe ou mudou de lugar. O Bão procurou até no fim da rua, mas não achou.</p>
        <p className={styles.hint}>Seu carrinho não precisa se perder junto: ele continua guardado neste aparelho.</p>
        <div className={styles.actions}>
          <Link href="/" className={styles.primary}><UtensilsCrossed size={18} aria-hidden="true" /> Voltar pro cardápio</Link>
          <NotFoundAssistButton className={styles.secondary} />
        </div>
      </section>
    </main>
  );
}
