import type { Product } from "@/data/products";

const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Count declared sandwich units, not a guess based on a drink's SKU or appetite.
 * A nested bundle is traversed with multiplicity; incomplete/cyclic data is unknown. */
export function servings(product:Product,byId:ReadonlyMap<string,Product>):number|null{
 if(!product.bundleItems?.length)return /^(tradicionais|artesanais|lanches)$/.test(normalize(product.category))?1:null;
 const stack=[{product,multiplicity:1,ancestors:new Set<string>()}];let n=0,work=0;
 while(stack.length){
  const {product:p,multiplicity,ancestors}=stack.pop()!;
  if(++work>4096||ancestors.has(p.id)||p.disponivel!==true||!Number.isSafeInteger(multiplicity))return null;
  if(p.bundleItems?.length){
   const next=new Set(ancestors).add(p.id);
   for(const child of p.bundleItems){
    const found=byId.get(child.productId);
    if(!found||!Number.isSafeInteger(child.quantity)||child.quantity<1)return null;
    stack.push({product:found,multiplicity:multiplicity*child.quantity,ancestors:next});
   }
  }else if(/^(tradicionais|artesanais|lanches)$/.test(normalize(p.category)))n+=multiplicity;
 }
 return Number.isSafeInteger(n)&&n>0?n:null;
}
