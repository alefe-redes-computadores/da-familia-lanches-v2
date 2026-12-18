import type { Product } from "@/data/products";

export type ResolvedBundleItem = {
  key: string;
  quantity: number;
  label: string;
  note?: string;
  product?: Product;
};

const norm = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR")
  .replace(/\b(burgers?|hot\s*dogs?)\b/g, "").replace(/\s+/g, " ").trim();

function legacy(value: string) {
  const clean=value.trim();
  const m=clean.match(/^(\d+)\s*[x×]?\s+(.+)$/i);
  const quantity=m?Math.max(1,Number(m[1])||1):1;
  let label=(m?m[2]:clean).trim();
  const gift=/\(\s*brinde\s*\)/i.test(label);
  label=label.replace(/\(\s*brinde\s*\)/gi,"").trim();
  return {quantity,label,note:gift?"Brinde":undefined};
}

function find(label:string, products:Product[], owner:string) {
  const target=norm(label);
  const list=products.filter(p=>p.id!==owner);
  return list.find(p=>norm(p.name)===target) ??
    list.find(p=>target.includes(norm(p.name)) || norm(p.name).includes(target));
}

export function resolveBundleItems(product:Product, products:Product[]):ResolvedBundleItem[] {
  if (!product.bundleItems?.length) return [];
  return product.bundleItems.map((item,index)=>{
    const linked=products.find(p=>p.id===item.productId);
    return {
      key:`${item.productId}-${index}`,
      quantity:Math.max(1,Math.trunc(item.quantity||1)),
      label:linked?.name||item.productId,
      note:item.note,
      product:linked,
    };
  });
}

/**
 * DC11: itens que a descricao/detalhes do combo anunciam mas que nao estao nos componentes cadastrados
 * (ex.: detalhes dizem "1 Kuat 2L" e a composicao so tem os 4 lanches). Somente exibicao: nunca vira estoque,
 * preco ou pedido. Quem decide a composicao operacional continua sendo o cadastro do catalogo.
 */
export function unlistedDetailsItems(product:Product, products:Product[]):{key:string;quantity:number;label:string}[] {
  if (!product.bundleItems?.length || !product.detailsItems?.length) return [];
  const tokens=(value:string)=>new Set(norm(value).split(/[^a-z0-9]+/).filter(Boolean));
  const subset=(a:Set<string>,b:Set<string>)=>a.size>0&&[...a].every(t=>b.has(t));
  const covered=resolveBundleItems(product,products).map(item=>tokens(item.product?.name||item.label)).filter(set=>set.size>0);
  const out:{key:string;quantity:number;label:string}[]=[];
  for (const raw of product.detailsItems) {
    const {quantity,label}=legacy(raw);
    const target=norm(label);
    const words=tokens(label);
    if (!target || covered.some(name=>subset(words,name)||subset(name,words))) continue;
    if (out.some(item=>norm(item.label)===target)) continue;
    out.push({key:`details-${target}`,quantity,label});
  }
  return out;
}

/** V55: validates operational bundle composition. Text is never operational authority. */
export function validateBundleItems(
  bundleItems: Array<{ productId?: string; id?: string; quantity?: number }> | undefined,
  availableProductIds?: Set<string>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const [index, item] of (bundleItems ?? []).entries()) {
    const productId = String(item?.productId ?? item?.id ?? "").trim();
    const quantity = Number(item?.quantity ?? 0);
    if (!productId) errors.push(`Componente ${index + 1}: produto obrigatório.`);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isInteger(quantity))
      errors.push(`Componente ${index + 1}: quantidade deve ser um inteiro maior que zero.`);
    if (productId && availableProductIds && !availableProductIds.has(productId))
      errors.push(`Componente ${index + 1}: produto "${productId}" não existe no catálogo.`);
  }
  return { valid: errors.length === 0, errors };
}
