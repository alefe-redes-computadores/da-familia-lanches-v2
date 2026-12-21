import { IS_HML, BUILD_SHORT_SHA } from '@/lib/buildInfo';
import styles from './HmlEnvironmentStrip.module.css';
/** Faixa compacta e persistente de homologação. Não renderiza nada fora do build HML. */
export function HmlEnvironmentStrip() {
  if (!IS_HML) return null;
  return <div className={styles.strip} role="status" aria-label="Ambiente de homologação com dados fictícios" data-dfl-hml-strip="true"><b>HML</b><span>ambiente de teste · dados fictícios</span><code>{BUILD_SHORT_SHA}</code></div>;
}
