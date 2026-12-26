/** Homologação: nenhum caminho leva a um canal real (WhatsApp, redes, plataformas, pagamento, telefone ou e-mail). */

/** Destinos que a homologação precisa para funcionar: o próprio Site e o login Google do Firebase de teste. */
const ALLOWED_HOSTS = /^(accounts\.google\.com|dfl-finance\.firebaseapp\.com|vercel\.live)$/;

export function isExternalDestination(href: string, origin: string): boolean {
  let url: URL;
  try { url = new URL(href, origin); } catch { return true; }
  if (url.protocol === "blob:" || url.protocol === "data:" || url.protocol === "about:") return false;
  if (url.protocol !== "https:" && url.protocol !== "http:") return true; // tel:, mailto:, whatsapp:, intent:
  if (url.origin === origin) return isExternalRedirectPath(url.pathname);
  return !ALLOWED_HOSTS.test(url.hostname);
}

/** Atalhos do próprio domínio que só existem para redirecionar para fora. */
export const EXTERNAL_REDIRECT_PATHS = ["/whats", "/insta", "/ifood", "/ifood-premium", "/99food", "/99food-premium", "/keeta", "/ir"] as const;
export const isExternalRedirectPath = (pathname: string) =>
  EXTERNAL_REDIRECT_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export const HML_BLOCKED_MESSAGE = "Homologação: este destino real está desligado. Nada foi aberto nem enviado.";

/** Compartilhar só o que é do próprio Site de teste: um texto solto (pedido, endereço) pode acabar na loja real. */
export const mayShareInHml = (data: { url?: string } | undefined, origin: string) => Boolean(data?.url) && !isExternalDestination(String(data!.url), origin);
