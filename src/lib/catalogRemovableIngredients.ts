/**
 * DFL SITE R246 — explicit removable ingredients in the commercial catalog.
 * A description is never permission to remove an ingredient. Only an admin-selected,
 * server-validated subset may appear in the OFF combo laboratory.
 * No price change, cart write, payment or Firestore access here.
 */
/** `portions`: quantas fatias o lanche leva; só o administrador informa. Ausente = retirada inteira. */
export type CatalogRemovableIngredient = Readonly<{id:string;label:string;portions?:number}>;
export const MAX_PORTIONS=9;
export const CATALOG_REMOVAL_POLICY_VERSION=1 as const;
const MAX_DETAILS=50,MAX_CHOICES=20;
const CONTROL=/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
const ID=/^[a-z][a-z0-9-]{0,79}$/;
function fail(reason:string):never{throw new Error(`REMOVABLE_${reason}`);}
const canon=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/\s+/g,' ').trim();
/** "2 presuntos" → 2 fatias de "presuntos": a quantidade escrita na composição não faz parte do nome. */
const COUNTED=/^\s*([2-9])\s*x?\s+(?=\p{L})/iu;
export const ingredientCount=(label:string)=>Number(COUNTED.exec(label)?.[1]??1);
export const ingredientName=(label:string)=>label.replace(COUNTED,'');
/** Stable IDs are derived from a *standalone* ingredient line, not a sentence. */
export function ingredientIdFromLabel(value:string):string{
 if(typeof value!=='string'||!value.trim()||value.length>100||CONTROL.test(value)||/[<>]/.test(value))fail('DETAIL_INVALID');
 const id=canon(ingredientName(value)).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 if(!ID.test(id))fail('DETAIL_ID_INVALID');
 return id;
}
/** Shows available candidates only; it does NOT authorize any removal. */
export function removableIngredientCandidates(details:readonly string[]|undefined):readonly CatalogRemovableIngredient[]{
 if(details==null)return [];
 if(!Array.isArray(details)||details.length>MAX_DETAILS)fail('DETAIL_LIST_INVALID');
 const choices:CatalogRemovableIngredient[]=[];
 const ids=new Set<string>();
 for(const detail of details){
  const id=ingredientIdFromLabel(detail);
  if(ids.has(id))fail('DETAIL_DUPLICATE_OR_AMBIGUOUS');
  ids.add(id);choices.push({id,label:detail.trim().replace(/\s+/g,' ')});
 }
 return choices;
}
/** Fail-closed policy validation, shared between admin UI, backend and read-only catalog. */
export function parseCatalogRemovableIngredients(
 raw:unknown,details:readonly string[]|undefined,category:string,bundleItems:unknown,
):CatalogRemovableIngredient[]{
 if(raw==null)return [];
 if(!Array.isArray(raw)||raw.length>MAX_CHOICES)fail('POLICY_INVALID');
 if(raw.length&& (category==='bebidas'||(Array.isArray(bundleItems)&&bundleItems.length>0)))fail('PRODUCT_INELIGIBLE');
 if(!raw.length)return [];
 const candidates=removableIngredientCandidates(details);
 const byId=new Map(candidates.map(item=>[item.id,item]));
 const used=new Set<string>();
 const portions=new Map<string,number>();
 for(const input of raw){
  if(!input||typeof input!=='object'||Array.isArray(input))fail('ENTRY_INVALID');
  const item=input as Record<string,unknown>;
  if(typeof item.id!=='string'||!ID.test(item.id)||typeof item.label!=='string'||
     !item.label.trim()||item.label.length>100||CONTROL.test(item.label))fail('ENTRY_INVALID');
  if(used.has(item.id))fail('DUPLICATE');
  const match=byId.get(item.id);
  if(!match||canon(match.label)!==canon(item.label))fail('NOT_IN_STRUCTURED_DETAILS');
  if(item.portions!==undefined&&item.portions!==null&&item.portions!==1){
   if(typeof item.portions!=='number'||!Number.isInteger(item.portions)||item.portions<2||item.portions>MAX_PORTIONS)fail('PORTIONS_INVALID');
   portions.set(item.id,item.portions as number);
  }
  used.add(item.id);
 }
 // Canonical order and labels always come from the product's structured details.
 return candidates.filter(item=>used.has(item.id)).map(item=>portions.has(item.id)?{...item,portions:portions.get(item.id)!}:item);
}
/** Never turn invalid or stale remote policy into a permission. */
export function safeRemoteRemovableIngredients(
 raw:unknown,details:readonly string[]|undefined,category:string,bundleItems:unknown,
):CatalogRemovableIngredient[]{
 try{return parseCatalogRemovableIngredients(raw,details,category,bundleItems);}
 catch{return [];}
}

/* Escolha do cliente: "id" retira tudo; "id~n" retira n fatias (n menor que o total). */
export function removedPortions(keys:readonly string[],item:CatalogRemovableIngredient):number{
 if(keys.includes(item.id))return item.portions??1;
 const part=keys.find(key=>key.startsWith(`${item.id}~`));
 const count=part?Number(part.slice(item.id.length+1)):0;
 return item.portions&&Number.isInteger(count)&&count>0&&count<item.portions?count:0;
}
export function withRemovedPortions(keys:readonly string[],item:CatalogRemovableIngredient,count:number):string[]{
 const rest=keys.filter(key=>key!==item.id&&!key.startsWith(`${item.id}~`));
 if(count<=0)return rest;
 return [...rest,count>=(item.portions??1)?item.id:`${item.id}~${count}`];
}
const slices=(count:number,name:string)=>`${count} ${count===1?'fatia':'fatias'} de ${name}`;
/** Textos que vão para o recado da cozinha: "Bacon" ou "1 fatia de Presunto". */
export function removalLabels(keys:readonly string[],items:readonly CatalogRemovableIngredient[]):string[]{
 return items.flatMap(item=>{
  const count=removedPortions(keys,item);
  if(!count)return [];
  if(!item.portions||count>=item.portions)return [item.label];
  return [ingredientCount(item.label)>1?`${count} de ${item.label}`:slices(count,item.label)];
 });
}
/** Caminho inverso, ao alterar um item da sacola a partir do recado gravado. */
export function removalKeys(noteParts:readonly string[],items:readonly CatalogRemovableIngredient[]):string[]{
 return items.flatMap(item=>{
  const name=item.label.toLocaleLowerCase('pt-BR');
  if(noteParts.includes(name))return [item.id];
  for(let count=1;count<(item.portions??1);count++)if(noteParts.includes(slices(count,name))||noteParts.includes(`${count} de ${name}`))return [`${item.id}~${count}`];
  return [];
 });
}
