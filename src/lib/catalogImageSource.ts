import { resilientMediaSource, cdnReadCandidates } from "@/lib/mediaReference";
import { legacyMediaBackup, mediaFallbacks } from "@/lib/legacyMediaReference";

/**
 * Enderecos que o `CatalogImage` tenta, em ordem, e se o primeiro e servido direto (sem o otimizador do Next).
 * ATENCAO: reproduz, instrucao por instrucao, o calculo inline de `CatalogImage.tsx` (que nao pode ser alterado
 * sem quebrar os contratos de resiliencia de midia R3/storage-R1/V43). `test-site-product-image-preload.cjs`
 * compara as duas versoes; se divergirem, o CI falha e o preload deixa de apontar para o endereco certo.
 */
export function catalogImageSources(srcInput: string, fallbackInput?: string) {
  const source = String(srcInput || "").trim();
  const backup = legacyMediaBackup(source);
  const preferred = resilientMediaSource(backup);
  const directRemote = /^https:\/\/raw\.githubusercontent\.com\//i.test(source) || preferred !== source;
  const originalCandidates = cdnReadCandidates(mediaFallbacks(preferred, backup, source), backup);
  const requestedFallback = String(fallbackInput || "").trim();
  const fallback = requestedFallback === source ? "" : requestedFallback;
  const fallbackBackup = legacyMediaBackup(fallback);
  const candidates = [...new Set([...originalCandidates, ...(fallback ? cdnReadCandidates(mediaFallbacks(resilientMediaSource(fallbackBackup), fallbackBackup, fallback), fallbackBackup) : [])])];
  return { candidates, directRemote };
}

/** URL absoluta https que o navegador pedira primeiro, quando e midia direta (pre-carregavel); senao null. */
export function preloadableCatalogImage(src: string, fallbackSrc?: string): string | null {
  const { candidates, directRemote } = catalogImageSources(src, fallbackSrc);
  const first = candidates[0];
  return directRemote && first && /^https:\/\/[^/\s]+\//i.test(first) ? first : null;
}
