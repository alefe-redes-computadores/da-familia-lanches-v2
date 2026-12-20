import type { Product } from "@/data/products";
import type { CartItem } from "@/store/cart.store";
import { impliedNameItems, resolveBundleItems } from "@/lib/catalogComposition";
import { drinksMentioned } from "@/lib/comboDrinkCheck";
import { remainingUpsellUnits } from "@/lib/upsellEntitlement";

export type SmartCartSuggestion = {
  kind: "upsell" | "drink" | "combo" | "complement";
  product: Product;
  eyebrow: string;
  title: string;
  description: string;
  saving?: number;
  upsellSourceId?: string;
  explicitUnitPrice?: number;
};

const norm = (value: unknown) => String(value ?? "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const isDrink = (product: Product) => {
  // DFL-R45-DRINK: combos com refrigerante nao sao bebidas avulsas.
  if (product.bundleItems?.length) return false;
  const text = norm(`${product.category} ${product.name} ${product.description ?? ""}`);
  return /\b(bebida|bebidas|refrigerante|refri|kuat|coca|guarana|suco|agua|fanta|2l|2 l|1l|1 l|600ml|600 ml|lata)\b/.test(text);
};

const isCombo = (product: Product) => Boolean(product.bundleItems?.length);

const stableHash = (value: string) =>
  [...value].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7);

const getRotationSeed = () => {
  const now = new Date();
  // Rotação estável o suficiente para não "piscar" a cada render,
  // mas não repete eternamente as mesmas sugestões para o mesmo carrinho.
  const window = Math.floor(now.getHours() / 3);
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${window}`;
};

function commercialFamily(product: Product) {
  const text = norm(`${product.category} ${product.name}`);
  if (isDrink(product)) return "drink";
  if (isCombo(product)) return "combo";
  if (/hot dog|hotdog|padana/.test(text)) return "hotdog";
  if (/artesanal|armaria|bitela|apruma|peleja|tudibom|custoso/.test(text))
    return "artesanal";
  if (/uai|bao|trem|cadim|burger|hamburg/.test(text))
    return "lanche";
  return norm(product.category) || "outro";
}

type BundleEvidence={ids:Set<string>;complete:boolean};
/** Use only explicit catalog IDs. A missing, paused or cyclic component is
 * not evidence of an equivalent purchasable combination. */
function bundleEvidence(root:Product,byId:ReadonlyMap<string,Product>):BundleEvidence{
 const ids=new Set<string>(),active=new Set<string>(),seen=new Set<string>();
 const stack:{product:Product;exit:boolean}[]=[{product:root,exit:false}];
 let work=0,complete=true;
 while(stack.length){
  if(++work>4096){complete=false;break;}
  const {product,exit}=stack.pop()!;
  if(exit){active.delete(product.id);continue;}
  if(active.has(product.id)){complete=false;continue;}
  if(seen.has(product.id))continue;
  seen.add(product.id);active.add(product.id);
  if(product.disponivel===false)complete=false;
  if(product.id!==root.id)ids.add(product.id);
  stack.push({product,exit:true});
  const children=product.bundleItems??[];
  if(children.length>4096-stack.length){complete=false;break;}
  for(const part of children){
   const child=byId.get(part.productId);
   if(!child||!Number.isSafeInteger(part.quantity)||part.quantity<1){complete=false;continue;}
   stack.push({product:child,exit:false});
  }
 }
 return {ids,complete};
}
function includedProductIds(items:CartItem[],byId:ReadonlyMap<string,Product>,evidence:(product:Product)=>BundleEvidence){
 const ids=new Set<string>();let complete=true;
 for(const item of items){
  const owner=byId.get(item.id);
  if(!owner){complete=false;continue;}
  const bundle=evidence(owner);
  if(!bundle.complete)complete=false;
  for(const id of bundle.ids)ids.add(id);
 }
 return {ids,complete};
}
function hasDrink(items:CartItem[],byId:ReadonlyMap<string,Product>,included:Set<string>,products:Product[]){
 // O nome do combo ("3 Trem + 1 Fanta 1L") tambem conta: bebida anunciada nao deve ser oferecida de novo.
 if(items.some(item=>{
  const owner=byId.get(item.id);
  if(!owner?.bundleItems?.length)return false;
  return drinksMentioned(owner).length>0||impliedNameItems(owner,products).some(part=>part.product&&isDrink(part.product));
 }))return true;
 return items.some(item=>isDrink(byId.get(item.id)??item))||
  [...included].some(id=>{const product=byId.get(id);return !!product&&isDrink(product)});
}
function matchingCombo(combo:Product,items:CartItem[],products:Product[],complete:boolean){
 if(!complete||!Number.isFinite(combo.price)||combo.price<0)return null;
 const parts=resolveBundleItems(combo,products).filter(part=>norm(part.note)!=="brinde");
 if(!parts.length)return null;
 const required=new Map<string,number>();
 for(const part of parts){
  if(!part.product||part.product.disponivel===false)return null;
  required.set(part.product.id,(required.get(part.product.id)??0)+part.quantity);
 }
 // Compare actual ordinary cart lines, never assume custom extras or
 // an attached upsell are interchangeable with a combo component.
 let separateCents=0;
 for(const [id,quantity] of required){
  if(!Number.isSafeInteger(quantity)||quantity<1)return null;
  const eligible=items.filter(item=>item.id===id&&!item.upsellSourceId&&
   !(item.selectedAddons??[]).length&&!item.observation?.trim()&&
   Number.isFinite(item.price)&&item.price>=0&&Number.isSafeInteger(item.quantity)&&item.quantity>0)
   .sort((a,b)=>a.price-b.price);
  let remaining=quantity;
  for(const line of eligible){
   const count=Math.min(remaining,line.quantity);
   separateCents+=Math.round(line.price*100)*count;
   remaining-=count;if(!remaining)break;
  }
  if(remaining>0||!Number.isSafeInteger(separateCents))return null;
 }
 const saving=separateCents-Math.round(combo.price*100);
 return saving>0?{saving:saving/100}:null;
}

export function selectSmartCartSuggestions(
  items: CartItem[],
  products: Product[],
  limit = 3,
): SmartCartSuggestion[] {
  if (!items.length) return [];

  // DFL-R58-CONTEXTUAL-CART: complemento proporcional ao pedido, sem inventar descontos.
  const cartSubtotal = items.reduce((sum, item) => sum + Math.max(0, Number(item.price) || 0) * Math.max(0, Number(item.quantity) || 0), 0);
  const complementaryCeiling = Math.max(12, cartSubtotal * 0.65);
  const byId=new Map(products.map(product=>[product.id,product]));
  const bundles=new Map<Product,BundleEvidence>();
  const evidence=(product:Product)=>{const cached=bundles.get(product);if(cached)return cached;const next=bundleEvidence(product,byId);bundles.set(product,next);return next;};
  const composition=includedProductIds(items,byId,evidence);
  const included=composition.ids;
  const cartIds=new Set(items.map(item=>item.id));
  const available = products.filter((product) =>
    product.disponivel !== false &&
    !cartIds.has(product.id) &&
    Number.isFinite(product.price)&&product.price>=0&&
    evidence(product).complete &&
    !included.has(product.id)
  );

  const cartSignature = items.map((item) => `${item.id}:${item.quantity}`).sort().join("|");
  const rotationKey = `${getRotationSeed()}|${cartSignature}|`;
  const result: SmartCartSuggestion[] = [];

  // 1. Upsell explícito: nunca inferir preço promocional dividindo combo.
  for (const sourceItem of items) {
    if(sourceItem.upsellSourceId)continue;
    const source=byId.get(sourceItem.id);
    if(!source?.upsellProductId||source.disponivel===false||!evidence(source).complete||typeof source.upsellUnitPrice!=="number"||!Number.isFinite(source.upsellUnitPrice))continue;
    const target=byId.get(source.upsellProductId);
    if(!target||target.disponivel===false||!evidence(target).complete||!Number.isFinite(target.price)||source.upsellUnitPrice<0||source.upsellUnitPrice>=target.price)continue;
    if(remainingUpsellUnits(items,source.id,target.id)<=0)continue;

    result.push({
      kind: "upsell",
      product: target,
      eyebrow: "PREÇO ESPECIAL COM SEU COMBO",
      title: `+1 ${target.name} por ${source.upsellUnitPrice.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
      })}`,
      description: `Oferta vinculada a ${source.name}.`,
      saving: target.price - source.upsellUnitPrice,
      upsellSourceId: source.id,
      explicitUnitPrice: source.upsellUnitPrice,
    });
    break;
  }

  // 2. Troca por combo somente quando os mesmos itens realmente ficam mais baratos.
  const combos = available
    .filter(isCombo)
    .map((product) => ({ product, match: matchingCombo(product,items,products,evidence(product).complete) }))
    .filter((entry): entry is { product: Product; match: { saving: number } } => Boolean(entry.match))
    .sort((a, b) => b.match.saving - a.match.saving);

  if (combos[0]) {
    result.push({
      kind: "combo",
      product: combos[0].product,
      eyebrow: "PODE COMPENSAR MAIS",
      title: combos[0].product.name,
      description: "Confira a composição: substituir itens equivalentes por este combo pode reduzir o subtotal.",
      saving: combos[0].match.saving,
    });
  }

  // 3. Bebida somente se nem o carrinho nem o conteúdo dos combos já tiver bebida.
  if (composition.complete && !hasDrink(items,byId,included,products)) {
    const drink = available
      .filter(product => isDrink(product) && Number.isFinite(product.price) && product.price > 0 && product.price <= Math.max(16, cartSubtotal * 0.8))
      .sort((a, b) =>
        Number(Boolean(b.isSuggestion)) - Number(Boolean(a.isSuggestion)) ||
        Number(Boolean(b.oldPrice && b.oldPrice > b.price)) -
          Number(Boolean(a.oldPrice && a.oldPrice > a.price)) ||
        stableHash(rotationKey + a.id) - stableHash(rotationKey + b.id)
      )[0];

    if (drink) {
      result.push({
        kind: "drink",
        product: drink,
        eyebrow: "FALTOU A BEBIDA?",
        title: drink.name,
        description: "Seu pedido ainda não tem bebida. Esta opção combina com o carrinho.",
      });
    }
  }

  // 4. Preenche vagas restantes com complementos comerciais elegíveis.
  if (result.length < limit) {
    const cartFamilies = new Set(
      items
        .map((item) => byId.get(item.id))
        .filter((product): product is Product => Boolean(product))
        .map(commercialFamily),
    );

    const complements = available
      .filter((product) =>
        product.isSuggestion &&
        Number.isFinite(product.price) && product.price > 0 &&
        product.price <= complementaryCeiling &&
        !isCombo(product) &&
        !isDrink(product) &&
        !result.some((entry) => entry.product.id === product.id)
      )
      .sort((a, b) => {
        const aNovel = cartFamilies.has(commercialFamily(a)) ? 0 : 1;
        const bNovel = cartFamilies.has(commercialFamily(b)) ? 0 : 1;
        return (
          bNovel - aNovel ||
          Number(Boolean(b.oldPrice && b.oldPrice > b.price)) -
            Number(Boolean(a.oldPrice && a.oldPrice > a.price)) ||
          stableHash(rotationKey + a.id) - stableHash(rotationKey + b.id)
        );
      });

    const usedFamilies = new Set(
      result.map((entry) => commercialFamily(entry.product)),
    );

    for (const extra of complements) {
      if (result.length >= limit) break;

      const family = commercialFamily(extra);
      const hasAlternativeFamily = complements.some(
        (candidate) =>
          candidate.id !== extra.id &&
          !usedFamilies.has(commercialFamily(candidate)),
      );

      if (usedFamilies.has(family) && hasAlternativeFamily) continue;

      result.push({
        kind: "complement",
        product: extra,
        eyebrow: "PARA COMPLETAR",
        title: extra.name,
        description: cartFamilies.has(family)
          ? "Uma opção da casa que combina com o restante do pedido."
          : "Uma opção diferente para completar seu pedido.",
      });
      usedFamilies.add(family);
    }
  }

  const priority: Record<SmartCartSuggestion["kind"], number> = {
    upsell: 0,
    combo: 1,
    drink: 2,
    complement: 3,
  };

  return result
    .filter((entry, index, list) =>
      list.findIndex((candidate) => candidate.product.id === entry.product.id) === index
    )
    .sort((a, b) => priority[a.kind] - priority[b.kind])
    .slice(0, limit);
}
