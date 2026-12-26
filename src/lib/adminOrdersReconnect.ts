/** Quando a fila do Admin deve se religar sozinha ao voltar à tela ou à internet.
 * Não é nova tentativa de envio: só reabre a leitura dos pedidos. */
export const STALE_AFTER_HIDDEN_MS = 5 * 60 * 1000;
export const MIN_GAP_MS = 5 * 1000;

export function shouldReconnectOrders(input: { failed: boolean; hiddenMs: number; sinceLastMs: number; visible: boolean; online: boolean }): boolean {
  if (!input.visible || !input.online || input.sinceLastMs < MIN_GAP_MS) return false;
  // Leitura caída religa na hora; leitura aparentemente boa só depois de muito tempo em segundo plano (o celular pode tê-la congelado).
  return input.failed || input.hiddenMs >= STALE_AFTER_HIDDEN_MS;
}
