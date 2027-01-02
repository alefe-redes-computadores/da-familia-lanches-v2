"use client";
import { IS_HML, BUILD_SHORT_SHA } from '@/lib/buildInfo';
import { useUIStore } from '@/store/ui';
import styles from './HmlEnvironmentStrip.module.css';
/** Faixa compacta de homologação; com modal de tela cheia aberto, vira um selo flutuante discreto. Nada fora do build HML. */
export function HmlEnvironmentStrip() {
  const modalOpen = useUIStore(s => Boolean(s.activeModal || s.assistOpen));
  if (!IS_HML) return null;
  return (
    <>
      <div className={styles.strip} role="status" aria-label="Ambiente de homologação com dados fictícios" data-dfl-hml-strip="true"><b>HML</b><span>ambiente de teste · dados fictícios</span><code>{BUILD_SHORT_SHA}</code></div>
      {modalOpen && <div className={styles.pill} aria-hidden="true" data-dfl-hml-pill="true"><b>HML</b><code>{BUILD_SHORT_SHA}</code></div>}
    </>
  );
}
