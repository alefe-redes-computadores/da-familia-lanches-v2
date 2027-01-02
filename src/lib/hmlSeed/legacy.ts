/** Adequação pontual dos pedidos fictícios antigos da homologação (autorizada pelo dono em 28/12/2026).
 * Só acrescenta a origem que a carga antiga deixou de gravar; nada de datas, pagamentos ou situação.
 * Parte dos pedidos fica como está, para a leitura de registro antigo continuar sendo exercitada. Sem imports de servidor. */
import { HML_MARK } from './policy';

export const LEGACY_BACKUPS = 'hml_legacy_backups';
export const LEGACY_STATE = 'hml_state/legacy_orders';
export const LEGACY_VERSION = 1;
/** Pedidos Pix que ganham a origem. 1009, 1012 e 1013 ficam antigos de propósito. */
export const LEGACY_TARGETS = ['HML-1001', 'HML-1004', 'HML-1005', 'HML-1008'] as const;

export function legacyPatch(saved: Record<string, unknown> | undefined): { sourceSystem: 'dfl_site' } | null {
  if (saved?.[HML_MARK] !== true || saved.sourceSystem) return null;
  return String(saved.metodoPagamento ?? '').trim().toLowerCase() === 'pix' ? { sourceSystem: 'dfl_site' } : null;
}
