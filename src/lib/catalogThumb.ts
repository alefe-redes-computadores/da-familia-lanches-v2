import { managedMediaKey } from "@/lib/mediaReference";

/** Aceita só mídia gerenciada (chave com hash) ou imagem local do site; qualquer outra coisa vira ausente. */
export function validThumbImage(value: unknown): string | undefined {
  const source = String(value ?? "").trim();
  if (!source || source.length > 500) return undefined;
  if (managedMediaKey(source)) return source;
  return /^\/img\/[a-zA-Z0-9._-]+\.webp$/i.test(source) ? source : undefined;
}

type Thumbable = { image: string; thumbImage?: string };

/**
 * Fontes para `CatalogImage` nos cards pequenos: miniatura primeiro, foto grande como reserva.
 * `override` é uma imagem editorial (variante de campanha) que tem prioridade sobre a miniatura.
 */
export function thumbSources(product: Thumbable, override?: string | null): { src: string; fallbackSrc?: string } {
  if (override) return { src: override, fallbackSrc: product.image };
  const thumb = validThumbImage(product.thumbImage);
  if (thumb && thumb !== product.image) return { src: thumb, fallbackSrc: product.image };
  return { src: product.image };
}
