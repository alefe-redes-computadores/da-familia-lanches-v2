import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";

/**
 * Cache na borda das leituras PÚBLICAS: a resposta é reaproveitada sem acordar a função. O navegador continua sem
 * guardar nada e o checkout nunca lê daqui (preço e disponibilidade são relidos do cadastro na transação do pedido).
 * Toda mudança administrativa apaga a etiqueta; se a purga falhar, a validade curta limita a defasagem.
 */
export const EDGE_TAGS = { catalog: "dfl-catalog", campaigns: "dfl-visual-campaigns", promotions: "dfl-promotions" } as const;
export const PROMOTIONS_EDGE_SECONDS = 120;
export const CATALOG_EDGE_SECONDS = 300;
export const CAMPAIGNS_EDGE_SECONDS = 120;
const CATALOG_CLIENT_LIMIT_MS = 60 * 60_000;
const CLIENT_MARGIN_SECONDS = 60;

/** Nunca guardar o cardápio além do prazo que o aplicativo ainda aceita (60 min desde a geração). */
export function catalogEdgeSeconds(generatedAt: string, now = Date.now()) {
  const remaining = Math.floor((Date.parse(generatedAt) + CATALOG_CLIENT_LIMIT_MS - now) / 1000) - CLIENT_MARGIN_SECONDS;
  return Number.isFinite(remaining) ? Math.max(0, Math.min(CATALOG_EDGE_SECONDS, remaining)) : 0;
}

export function edgeCacheHeaders(tag: string, seconds: number): Record<string, string> {
  return seconds > 0 ? { "Vercel-CDN-Cache-Control": `public, max-age=${seconds}`, "Vercel-Cache-Tag": tag } : {};
}

export async function purgeEdge(tag: string) {
  try {
    await dangerouslyDeleteByTag(tag);
    return true;
  } catch (error) {
    console.warn("[edge-cache] purga falhou:", tag, error instanceof Error ? error.message : error);
    return false;
  }
}
