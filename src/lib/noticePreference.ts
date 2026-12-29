/** A escolha de receber avisos pelo WhatsApp é do cliente e vale neste aparelho até ele mudar, por conta.
 * Sem escolha registrada, a tela mostra ligado; a autorização só é gravada no toque de confirmar o pedido. */
const key = (scope: string) => `dfl:avisos-whatsapp:${scope || "visitante"}`;
export function readWhatsAppChoice(scope: string): boolean {
  try { return window.localStorage.getItem(key(scope)) !== "0"; } catch { return true; }
}
export function hasWhatsAppChoice(scope: string): boolean {
  try { return window.localStorage.getItem(key(scope)) !== null; } catch { return false; }
}
/** Sem escolha neste aparelho, quem tem conta herda a do último pedido; só uma recusa registrada desliga. */
export function inheritedWhatsAppChoice(scope: string, lastConsent: unknown): boolean {
  return !hasWhatsAppChoice(scope) && lastConsent === false ? false : readWhatsAppChoice(scope);
}
export function saveWhatsAppChoice(scope: string, wanted: boolean): void {
  try { window.localStorage.setItem(key(scope), wanted ? "1" : "0"); } catch { /* armazenamento opcional */ }
}
