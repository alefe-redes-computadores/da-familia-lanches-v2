import type { Product } from "@/data/products";
export const CATALOG_SEARCH_EVENT = "dfl:catalog-search";
export function normalizeCatalogTerm(value: unknown) { return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim(); }
function distance(a:string,b:string){if(Math.abs(a.length-b.length)>3)return 99;const r=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=r[0];r[0]=i;for(let j=1;j<=b.length;j++){const o=r[j];r[j]=Math.min(r[j]+1,r[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=o}}return r[b.length]}
/** Variantes linguísticas (não são regras comerciais): grafias e apelidos comuns do cardápio brasileiro. */
const SEARCH_SYNONYMS:Record<string,string>={burger:"hamburguer",burguer:"hamburguer",hamburger:"hamburguer",hamburguers:"hamburguer",refri:"refrigerante",refris:"refrigerante",xis:"x",fritas:"batata",frita:"batata",milkshake:"shake",refrigerantes:"refrigerante"};
const KEEP_S=new Set(["x","tres","gas","mais","pas","cris","bis"]);
function singular(w:string){if(w.length<4||KEEP_S.has(w))return w;if(w.endsWith("oes"))return w.slice(0,-3)+"ao";if(w.endsWith("res")||w.endsWith("zes"))return w.slice(0,-2);if(w.endsWith("s")&&!w.endsWith("ss"))return w.slice(0,-1);return w}
/** "sem cebola": o cliente não quer o ingrediente, então o termo não pode ser tratado como busca por ele (isso é personalização, não filtro). */
export function searchIntent(raw:string){const words=normalizeCatalogTerm(raw).split(" ").filter(Boolean);const kept:string[]=[],without:string[]=[];for(let i=0;i<words.length;i++){if((words[i]==="sem"||words[i]==="nao")&&i+1<words.length){without.push(words[i+1]);i++;continue}kept.push(words[i])}return{positive:kept.join(" "),without}}
export function canonicalSearchQuery(raw:string){return searchIntent(raw).positive.split(" ").filter(Boolean).map(w=>SEARCH_SYNONYMS[w]??SEARCH_SYNONYMS[singular(w)]??singular(w)).join(" ")}
export function catalogSearchScore(product:Product,raw:string){const q0=normalizeCatalogTerm(raw);if(!q0)return 1;const direct=catalogSearchScoreNormalized(product,q0);const canon=canonicalSearchQuery(raw);if(!canon||canon===q0)return direct;return Math.max(direct,catalogSearchScoreNormalized(product,canon))}
function catalogSearchScoreNormalized(product:Product,q:string){if(!q)return 1;const name=normalizeCatalogTerm(product.name),details=normalizeCatalogTerm((product.detailsItems??[]).join(" ")),bundle=normalizeCatalogTerm((product.bundleItems??[]).map(i=>`${i.productId} ${i.note??""}`).join(" ")),desc=normalizeCatalogTerm(product.description),category=normalizeCatalogTerm(product.category);if(name===q)return 1000;if(name.startsWith(q))return 900;if(name.includes(q))return 800;if(bundle.includes(q))return 650;if(details.includes(q))return 600;if(desc.includes(q))return 500;if(category.includes(q))return 350;
// R84: o cliente pode digitar "lanche" mesmo quando o título comercial é Uai,
// Bitela ou Armaria. Só produtos cujo texto comercial prova ser um lanche entram;
// bebidas, taxas e produtos indisponíveis continuam sob os filtros da Home.
if((q==="lanche"||q==="lanches") && /\b(lanche|lanches|hamburguer|hamburgueres|burger|burgers|sanduiche|sanduiches|pao)\b/.test([name,details,desc,category].join(" ")))return 335;
const qw=q.split(" "),nw=name.split(" ");// Palavras podem aparecer distribuídas entre nome, ingredientes e descrição.
const fields=[name,details,bundle,desc,category];
if(qw.length>1 && qw.every(w=>w.length>=2 && fields.some((field)=>field.split(" ").some((token)=>token===w || (w.length>=4 && token.startsWith(w)))))) {
  return qw.some(w=>name.split(" ").includes(w))?460:320;
}
return qw.every(w=>w.length>=3&&nw.some(n=>distance(w,n)<=Math.min(2,Math.floor(w.length/4))))?300:0}
export function rankCatalogProducts(products:Product[],raw:string){return products.map((product,index)=>({product,index,score:catalogSearchScore(product,raw)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.product)}
