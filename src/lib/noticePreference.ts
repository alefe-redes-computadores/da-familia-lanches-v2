/** A escolha de receber avisos pelo WhatsApp é do cliente e vale neste aparelho até ele mudar, por conta.
 * Sem escolha registrada, a tela mostra ligado; a autorização só é gravada no toque de confirmar o pedido. */
const key = (scope: string) => `dfl:avisos-whatsapp:${scope || "visitante"}`;
export function readWhatsAppChoice(scope: string): boolean {
  try { return window.localStorage.getItem(key(scope)) !== "0"; } catch { return true; }
}
export function saveWhatsAppChoice(scope: string, wanted: boolean): void {
  try { window.localStorage.setItem(key(scope), wanted ? "1" : "0"); } catch { /* armazenamento opcional */ }
}
