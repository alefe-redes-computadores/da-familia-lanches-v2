import type { Product } from "@/data/products";
import { SITE_ORIGIN } from "./publicSiteIdentity";
import { productHref } from "./productRoutes";

const absolute = (value: string) => (/^https?:\/\//i.test(value) ? value : SITE_ORIGIN + (value.startsWith("/") ? value : "/" + value));

/**
 * Dados estruturados schema.org/Product para a página pública do produto.
 * Só descreve o que o catálogo já mostra (nome, descrição, foto, preço).
 * Sem avaliações ou notas inventadas.
 */
export function productSchema(product: Product, imageUrl?: string | null) {
  if (!product.name || !Number.isFinite(product.price) || product.price < 0) return null;
  const url = SITE_ORIGIN + productHref(product);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": url + "#product",
    name: product.name,
    description: product.description,
    ...((imageUrl || product.image) ? { image: [absolute(imageUrl || product.image)] } : {}),
    sku: product.id,
    brand: { "@type": "Brand", name: "Da Família Lanches" },
    offers: {
      "@type": "Offer",
      url,
      price: product.price.toFixed(2),
      priceCurrency: "BRL",
      availability: product.disponivel === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      seller: { "@id": SITE_ORIGIN + "/#restaurant" },
    },
  };
}
