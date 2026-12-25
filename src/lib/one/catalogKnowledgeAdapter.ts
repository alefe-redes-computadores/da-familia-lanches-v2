import type { CatalogKnowledgeProduct, CatalogRelation, CatalogKnowledgeHit } from './catalogKnowledge'
/** Adapter for Site's existing catalog snapshot; do not call network or change cart.
 * Caller supplies the actual published/loaded revision and canonical eligible
 * add-on/removal policies. Missing completeness provenance fails closed.
 */
export interface SnapshotProduct {
  id:string;name:string;category:string;disponivel:boolean;detailsItems?:readonly string[];
  bundleItems?:readonly {productId:string;quantity:number}[];
  removableIngredients?:readonly {id:string;label:string}[];
}
export interface SnapshotAddon {id:string;name:string;price:number;disponivel?:boolean}
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
export interface SnapshotPolicies<P extends SnapshotProduct,A extends SnapshotAddon> {
  // Must be canonical availableAddonsForProduct, then feasibility checked
  // using group/min/max policy; never pass all global add-ons blindly.
  eligibleAddons:(product:P,all:readonly A[])=>readonly A[];
  permittedRemovals:(product:P)=>readonly {id:string;label:string}[];
  completeCompositionIds?:ReadonlySet<string>;
}
export function adaptCatalogKnowledge<P extends SnapshotProduct,A extends SnapshotAddon>(
  products:readonly P[],addons:readonly A[],revision:string,policy:SnapshotPolicies<P,A>
):CatalogKnowledgeProduct[] {
  if(!revision)return []
  const counts=new Map<string,number>()
  for(const p of products)counts.set(p.id,(counts.get(p.id)??0)+1)
  const byId=new Map(products.filter(p=>counts.get(p.id)===1).map(p=>[p.id,p]))
  const addonById=new Map<string,A>()
  const duplicateAddons=new Set<string>()
  for(const a of addons){
    if(addonById.has(a.id))duplicateAddons.add(a.id)
    addonById.set(a.id,a)
  }
  return products.filter(p=>p.disponivel&&counts.get(p.id)===1).map(p=>{
    const relations:CatalogRelation[]=[]
    const seenRelations=new Set<string>()
    const push=(r:CatalogRelation)=>{
      const key=[r.kind,r.id,r.sourceId].join('|')
      if(!seenRelations.has(key)){seenRelations.add(key);relations.push(r)}
    }
    const stack:{node:P;exit:boolean}[]=[{node:p,exit:false}]
    const visited=new Set<string>(),active=new Set<string>()
    let complete=true,structuralValid=true,work=0
    while(stack.length){
      if(++work>4096){structuralValid=false;complete=false;break}
      const entry=stack.pop()!
      const item=entry.node
      if(entry.exit){active.delete(item.id);continue}
      if(active.has(item.id)){structuralValid=false;complete=false;continue}
      if(visited.has(item.id))continue
      visited.add(item.id);active.add(item.id)
      if(!item.disponivel){structuralValid=false;complete=false;active.delete(item.id);continue}
      if(!policy.completeCompositionIds?.has(item.id))complete=false
      stack.push({node:item,exit:true})
      const children=item.bundleItems??[]
      if(children.length){
        if(children.length>4096-stack.length){structuralValid=false;complete=false;break}
        for(const link of children){
          const child=byId.get(link.productId)
          if(!child||!Number.isSafeInteger(link.quantity)||link.quantity<1||!child.disponivel){structuralValid=false;complete=false;continue}
          stack.push({node:child,exit:false})
        }
      }else{
        if(item.id!==p.id)push({id:item.id,label:item.name,kind:'accompanies',sourceId:item.id,revision})
        // Published structured ingredient rows, not descriptive marketing copy.
        for(const label of item.detailsItems??[]){
          const id=norm(label)
          if(id)push({id,label,kind:'contains',sourceId:item.id,revision})
        }
        if(item.id===p.id)for(const remove of policy.permittedRemovals(item)){
          // Removal must be independently permitted AND match existing detail.
          if(remove.id===norm(remove.label)&&relations.some(r=>r.kind==='contains'&&r.id===remove.id))
            push({id:remove.id,label:remove.label,kind:'permits-removal',sourceId:item.id,revision})
        }
      }
    }
    // A broken/cyclic bundle does not justify positive commercial assertions.
    // Keep only the canonical eligible extra policy for non-bundle products.
    const validRelations=structuralValid?relations:[]
    if(!p.bundleItems?.length){
      for(const suggested of policy.eligibleAddons(p,addons)){
        const a=addonById.get(suggested.id)
        if(!a||duplicateAddons.has(a.id)||a.disponivel===false||!Number.isFinite(a.price)||a.price<0||!Number.isSafeInteger(Math.round(a.price*100)))continue
        push({id:a.id,label:a.name,kind:'accepts-addon',sourceId:a.id,revision,priceCents:Math.round(a.price*100)})
      }
    }
    return {id:p.id,name:p.name,category:['tradicionais','artesanais'].includes(p.category)?p.category+' lanche lanches':p.bundleItems?.length?p.category+' combo combos':p.category,available:p.disponivel,revision,relations:validRelations,compositionComplete:complete}
  })
}
export function catalogRelationLabel(hit:CatalogKnowledgeHit):{title:string;detail?:string}{
  switch(hit.match){
    case 'included':return {title:'Já faz parte',detail:'Conforme a composição publicada.'}
    case 'configurable':return {title:'Pode adicionar',detail:hit.priceCents===undefined?'Conferir opções':'+ '+(hit.priceCents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})+' por unidade; confira na personalização.'}
    case 'removable':return {title:'Pode solicitar retirada',detail:'Confirme na personalização. Não é garantia de ausência de alérgenos.'}
    // O aviso de alergia aparece uma vez no topo da busca, não em cada cartão.
    case 'not-listed':return {title:'Não consta na composição'}
    case 'similar':return {title:'Opção semelhante',detail:'Confira a composição antes de escolher.'}
  }
}

/** Builds an actual feasible selection with the requested add-on using the
 * canonical configuration and final inspectProductSelections callback.
 * Conservative: quantity-repeat mode is not assumed. No unavailable option or
 * impossible mandatory group is promoted by a search result.
 */
export function eligibleAddonsWithWitness<A extends SnapshotAddon>(
  available:readonly A[],
  policy:{valid:boolean;min:number;max:number;groups:readonly {min:number;max:number;addonIds:readonly string[]}[]},
  validate:(ids:readonly string[])=>boolean
):A[]{
  if(!policy.valid||!Number.isInteger(policy.min)||!Number.isInteger(policy.max)||policy.min<0||policy.max<1||policy.max>20||policy.min>policy.max)return []
  const ids=new Set<string>(),duplicates=new Set<string>()
  for(const a of available){if(ids.has(a.id))duplicates.add(a.id);ids.add(a.id)}
  const groupOf=new Map<string,number>()
  for(const [i,g] of policy.groups.entries()){
    if(!Number.isInteger(g.min)||!Number.isInteger(g.max)||g.min<0||g.max<1||g.min>g.max||g.max>g.addonIds.length)return []
    for(const id of g.addonIds){if(groupOf.has(id))return [];groupOf.set(id,i)}
  }
  const items=available.filter(a=>a.id&&!duplicates.has(a.id)&&a.disponivel!==false&&Number.isFinite(a.price)&&a.price>=0&&
      (!policy.groups.length||groupOf.has(a.id)))
  return items.filter(target=>{
    const selected=[target.id]
    const count=(g:number)=>selected.filter(id=>groupOf.get(id)===g).length
    const add=(id:string)=>{
      if(selected.length>=policy.max||selected.includes(id))return false
      const g=groupOf.get(id)
      if(g!==undefined&&count(g)>=policy.groups[g].max)return false
      selected.push(id);return true
    }
    for(let i=0;i<policy.groups.length;i++){
      for(const a of items){
        if(count(i)>=policy.groups[i].min)break
        if(groupOf.get(a.id)===i)add(a.id)
      }
      if(count(i)<policy.groups[i].min)return false
    }
    for(const a of items){if(selected.length>=policy.min)break;add(a.id)}
    return selected.length>=policy.min&&validate(selected)
  })
}
