import type { Product } from "@/data/products";
import { bundleEvidence } from "@/lib/one/bundleEvidence";

function norm(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/coca-cola/g, "coca").replace(/\s+/g, " ").trim();
}
const stripNegative=(text:string)=>text.replace(/\b(?:sem|nao acompanha|nao inclui)\s+(?:(?:um|uma|o|a)\s+)?(?:bebidas?|refrigerantes?|refri|coca|fanta|kuat|guarana|sprite|del ?valle|pepsi|schweppes)(?:\s*\d+(?:[.,]\d+)?\s*(?:ml|l))?\b/g,"");
const DRINK = /\b(coca|fanta|kuat|guarana|sprite|del ?valle|pepsi|schweppes)\b[^,;]*?(\d+(?:[.,]\d+)?)\s?(ml|l)\b/g;

/** Bebidas citadas no nome/itens do combo (ex.: "fanta 1l"). */
export function drinksMentioned(product: Pick<Product, "name" | "detailsItems">): string[] {
  const text = stripNegative(norm([product.name, ...(product.detailsItems ?? [])].join(" , ")));
  const out = new Set<string>();
  for (const m of text.matchAll(DRINK)) out.add(`${m[1].replace(" ", "")} ${m[2].replace(",", ".")}${m[3]}`);
  return [...out];
}

/**
 * Combo que cita uma bebida mas não a tem na composição: se a bebida for pausada, o combo continua à venda sem ela.
 * Só olha combos com composição; leitura pura, sem alterar nada.
 */
export function comboDrinkGaps(product: Product, catalog: readonly Product[]): string[] {
  if (!product.bundleItems?.length) return [];
  const byId = new Map(catalog.map(p => [p.id, p]));
  const evidence=bundleEvidence(product,byId);
  const canonical=(drink:string)=>{
    const m=/^(\S+) (\d+(?:\.\d+)?)(ml|l)$/.exec(drink);
    return m?m[1]+":"+Number(m[2])*(m[3]==="l"?1000:1):drink;
  };
  const inBundle=new Set([...evidence.ids].map(id=>byId.get(id))
    .filter((p):p is Product=>!!p&&p.disponivel!==false&&p.category==="bebidas")
    .flatMap(p=>drinksMentioned(p).map(canonical)));
  return drinksMentioned(product).filter(drink=>!inBundle.has(canonical(drink)));
}
