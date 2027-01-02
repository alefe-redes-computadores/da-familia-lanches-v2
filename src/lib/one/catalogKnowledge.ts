/**
 * ONE catalog relations v1. Adapter supplies verified public catalog relations
 * and effective eligible modifiers from canonical policy. No purchase writes.
 * A name or description alone never proves inclusion or removal.
 */
export type CatalogRelationKind='contains'|'accepts-addon'|'permits-removal'|'accompanies'|'similar'
export type CatalogRelation=Readonly<{id:string;label:string;kind:CatalogRelationKind;sourceId:string;revision:string;priceCents?:number}>
export type CatalogKnowledgeProduct=Readonly<{
  id:string;name:string;category:string;available:boolean;revision:string;
  relations:readonly CatalogRelation[]; compositionComplete:boolean
}>
export type RelationMatch='included'|'configurable'|'not-listed'|'removable'|'similar'
export type CatalogKnowledgeHit=Readonly<{id:string;match:RelationMatch;evidence:readonly CatalogRelation[];priceCents?:number}>
const normalize=(x:string)=>x.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g,' ').trim()
const phrase=(haystack:string,needle:string)=>(' '+haystack+' ').includes(' '+needle+' ')
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0
const priorities:Record<RelationMatch,number>={included:0,configurable:1,'not-listed':2,removable:3,similar:4}
type IndexedRelation={raw:CatalogRelation;label:string}
type IndexedProduct={raw:CatalogKnowledgeProduct;name:string;category:string;relations:IndexedRelation[]}
export function buildCatalogKnowledgeIndex(input:readonly CatalogKnowledgeProduct[]):readonly IndexedProduct[] {
  const counts=new Map<string,number>()
  for(const p of input)counts.set(p.id,(counts.get(p.id)??0)+1)
  return input.filter(p=>p.available&&p.id&&p.revision&&counts.get(p.id)===1).map(raw=>{
    const relations=raw.relations.filter(r=>r.id&&r.sourceId&&r.revision===raw.revision&&
      ['contains','accepts-addon','permits-removal','accompanies','similar'].includes(r.kind)&&normalize(r.label)&&
      (r.kind!=='accepts-addon'||typeof r.priceCents==='number'&&Number.isSafeInteger(r.priceCents)&&r.priceCents>=0))
    return {raw:{...raw,compositionComplete:raw.compositionComplete&&relations.length===raw.relations.length},name:normalize(raw.name),category:normalize(raw.category),relations:relations.map(r=>({raw:r,label:normalize(r.label)}))}
  })
}
/** Explicit structured query; ordinary product/SKU search remains an adapter's responsibility.
 * Negative result 'not-listed' means not listed in complete commercial composition,
 * NOT medically safe or a guarantee of absence. 'removable' requires explicit policy.
 */
export function isCatalogRelationQuery(query:string):boolean {
  return /^(?:(.+?) )?(com|sem) (.+)$/.test(normalize(query).slice(0,100))
}
export function searchCatalogRelations(index:readonly IndexedProduct[],query:string):CatalogKnowledgeHit[] {
  const q=normalize(query).slice(0,100)
  const m=/^(?:(.+?) )?(com|sem) (.+)$/.exec(q)
  if(!m)return []
  const [,subject='',polarity,term]=m
  if(!term||term.includes(' sem ')||term.includes(' com ')||term.includes(' e '))return []
  const hits:CatalogKnowledgeHit[]=[]
  for(const p of index){
    // A general subject must match a real category/name, never an unrelated SKU.
    if(subject&&!phrase(p.name,subject)&&!phrase(p.category,subject)&&
      !(subject==='lanche'&&phrase(p.category,'lanches'))&&
      !(subject==='lanches'&&phrase(p.category,'lanche')))continue
    const relevant=p.relations.filter(r=>phrase(r.label,term)).map(r=>r.raw)
    const included=relevant.filter(r=>r.kind==='contains'||r.kind==='accompanies')
    if(polarity==='sem'){
      // Do not promote an optional extra or a similar product as an exclusion.
      if(included.length){
        const removable=included.every(r=>r.kind==='contains'&&relevant.some(x=>x.kind==='permits-removal'&&x.id===r.id))
        if(removable)hits.push({id:p.raw.id,match:'removable',evidence:relevant.filter(x=>x.kind==='contains'||x.kind==='permits-removal')})
      }else if(p.raw.compositionComplete&&!relevant.some(r=>r.kind==='permits-removal')){
        hits.push({id:p.raw.id,match:'not-listed',evidence:[]})
      }
      continue
    }
    if(included.length){hits.push({id:p.raw.id,match:'included',evidence:included});continue}
    const available=relevant.filter(r=>r.kind==='accepts-addon').sort((a,b)=>(a.priceCents??0)-(b.priceCents??0)||cmp(a.id,b.id))
    if(available.length){hits.push({id:p.raw.id,match:'configurable',evidence:[available[0]],priceCents:available[0].priceCents});continue}
    const similar=relevant.filter(r=>r.kind==='similar')
    if(similar.length)hits.push({id:p.raw.id,match:'similar',evidence:similar})
  }
  return hits.sort((a,b)=>priorities[a.match]-priorities[b.match]||cmp(a.id,b.id))
}
