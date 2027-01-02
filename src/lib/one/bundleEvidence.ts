import type { Product } from "@/data/products";
export type BundleEvidence={ids:Set<string>;complete:boolean};
/** Use only explicit catalog IDs. A missing, paused or cyclic component is
 * not evidence of an equivalent purchasable combination. */
export function bundleEvidence(root:Product,byId:ReadonlyMap<string,Product>):BundleEvidence{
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
