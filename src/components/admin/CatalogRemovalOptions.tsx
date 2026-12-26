'use client';
import { DflNotice } from "@/components/ui/DflNotice";
/** R246 Admin: explicit per-product removal allowlist. Does not turn on combo checkout. */
import type {ChangeEvent} from 'react';
import type {CatalogRemovableIngredient} from '@/lib/catalogRemovableIngredients';
import {MAX_PORTIONS,ingredientCount,removableIngredientCandidates,parseCatalogRemovableIngredients} from '@/lib/catalogRemovableIngredients';
import styles from './CatalogRemovalOptions.module.css';
type Props=Readonly<{
 detailsItems:string;category:string;hasBundle:boolean;value:readonly CatalogRemovableIngredient[];
 complete:boolean;noRemovals:boolean;
 onChange:(next:CatalogRemovableIngredient[],noRemovalsAllowed?:boolean)=>void;onCompleteChange:(next:boolean)=>void;
}>;
export function CatalogRemovalOptions({detailsItems,category,hasBundle,value,complete,noRemovals,onChange,onCompleteChange}:Props){
 const isEligible=category!=='bebidas'&&!hasBundle;
 let choices:readonly CatalogRemovableIngredient[]=[];
 let issue='';
 try{
  choices=removableIngredientCandidates(detailsItems.split('\n').map(s=>s.trim()).filter(Boolean));
  if(value.length)parseCatalogRemovableIngredients(value,choices.map(c=>c.label),category,hasBundle?[{}]:[]);
 }catch{issue='Revise os ingredientes e a seleção: há um nome duplicado, alterado ou inválido.';}
 if(!isEligible)return <section className={styles.root} aria-label="Ingredientes removíveis"><strong>Retirada de ingredientes</strong><small>Indisponível para bebidas e produtos que são combos. Configure nos lanches que compõem o combo.</small>{value.length>0&&<p role="alert" className={styles.warning}>Remova as permissões anteriores antes de salvar. <button type="button" onClick={()=>onChange([])}>Limpar seleção</button></p>}</section>;
 const selected=new Set(value.map(v=>v.id));
 return <section className={styles.root} aria-label="Ingredientes removíveis do produto">
  <div className={styles.heading}><strong>Retiradas permitidas</strong><span>{value.length===1?"1 ativa":`${value.length} ativas`}</span></div>
  <p>Escolha o que o cliente poderá retirar. Marque só o que a cozinha realmente consegue tirar; o ingrediente estar na composição não libera a retirada.</p>
  {choices.length?<div className={styles.list} role="group" aria-label="Ingredientes que o cliente poderá retirar">{choices.map(item=><label key={item.id} className={styles.choice} data-selected={selected.has(item.id)}>
   <input type="checkbox" checked={selected.has(item.id)} onChange={(e:ChangeEvent<HTMLInputElement>)=>onChange(e.target.checked?[...value,ingredientCount(item.label)>1?{...item,portions:ingredientCount(item.label)}:item]:value.filter(v=>v.id!==item.id))}/>
   <span>{item.label}</span>
  </label>)}</div>:<small>Cadastre primeiro a composição, com um ingrediente por linha.</small>}
  {value.length>0&&<div className={styles.portions} role="group" aria-label="Fatias de cada ingrediente">
   <small>Se o ingrediente vem em fatias, informe quantas: o cliente poderá tirar só parte. Deixe 1 para retirada inteira.</small>
   {value.map(item=><label key={item.id}><span>{item.label}</span><input type="number" inputMode="numeric" min={1} max={MAX_PORTIONS} value={item.portions??1} onChange={e=>{
    const count=Math.min(MAX_PORTIONS,Math.max(1,Math.trunc(Number(e.target.value)||1)));
    onChange(value.map(v=>v.id!==item.id?v:count>1?{id:v.id,label:v.label,portions:count}:{id:v.id,label:v.label}));
   }}/></label>)}
  </div>}
  {choices.length>0&&<div className={styles.rules}>
   <label className={styles.choice} data-selected={complete}><input type="checkbox" checked={complete} onChange={e=>onCompleteChange(e.target.checked)}/><span>A lista de ingredientes está completa</span></label>
   <label className={styles.choice} data-selected={noRemovals&&!value.length}><input type="checkbox" checked={noRemovals&&!value.length} disabled={value.length>0} onChange={e=>onChange([],e.target.checked)}/><span>Este lanche não permite retirada</span></label>
  </div>}
  {choices.length>0&&<small>{complete?"Com a lista completa, o Bão pode dizer que um ingrediente não faz parte do lanche. ":"Marque só se nenhum ingrediente está faltando na lista. "}{!value.length&&!noRemovals?"Sem decidir a retirada, o cliente combina na observação do item.":""}</small>}
  {issue&&<DflNotice tone="warning" surface="dark">{issue}</DflNotice>}
  <small>Só os ingredientes marcados aparecem para o cliente. As remoções não geram desconto. Personalização individual de combos ainda está desativada.</small>
 </section>;
}
