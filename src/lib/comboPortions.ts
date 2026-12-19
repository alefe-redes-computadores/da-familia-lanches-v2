import type { Addon } from "@/data/addons";
import type { Product } from "@/data/products";
import { availableAddonsForProduct } from "@/lib/catalog";

type BundlePiece = { quantity: number; product?: Product | null };

/**
 * Quantos lanches do combo podem receber UMA porção deste adicional.
 * Uma unidade de adicional é sempre UMA porção (nunca multiplicada pelo combo).
 * Em combo misto conta só os itens cujo produto aceita o adicional (ex.: bebida não conta).
 * Produto simples = 1.
 */
export function eligiblePortions(addon: Addon, bundle: readonly BundlePiece[] | null, catalog: Addon[]): number {
  if (!bundle || bundle.length === 0) return 1;
  return bundle.reduce((sum, piece) => {
    if (!piece.product || !Number.isFinite(piece.quantity) || piece.quantity <= 0) return sum;
    const accepts = availableAddonsForProduct(piece.product, catalog).some((candidate) => candidate.id === addon.id);
    return accepts ? sum + piece.quantity : sum;
  }, 0);
}

/** Texto curto do que o cliente escolheu, por combo (ex.: "5 de 5 lanches"). */
export function coverageLabel(units: number, portions: number): string {
  if (portions <= 1) return "";
  if (units >= portions) return portions + " de " + portions + " lanches";
  return units + " de " + portions + " lanches";
}
