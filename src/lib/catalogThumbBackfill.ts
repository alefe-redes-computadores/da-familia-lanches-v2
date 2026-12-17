import type { Product } from "@/data/products";
import { validThumbImage } from "@/lib/catalogThumb";
import { managedMediaKey, resilientMediaSource } from "@/lib/mediaReference";

/** Produtos sem miniatura cuja foto pode ser lida na mesma origem (midia gerenciada ou /img/*.webp). */
export function thumbBackfillCandidates(products: readonly Product[]): Product[] {
  return products.filter(product => !product.thumbImage && Boolean(product.image) &&
    (Boolean(managedMediaKey(product.image)) || Boolean(validThumbImage(product.image)) || /^\/img\/[a-zA-Z0-9._-]+\.webp$/i.test(product.image)));
}

/** Endereco de mesma origem (sem CORS) para ler a foto grande no navegador. */
export function thumbBackfillSource(image: string): string {
  return resilientMediaSource(image);
}
