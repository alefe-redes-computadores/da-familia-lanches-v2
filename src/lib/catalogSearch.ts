import type { Product } from "@/data/products";
import { CATALOG_SEARCH_EVENT } from "@/lib/catalogSearchEvent";
import { correctQuery, SEARCH_ALIASES as SEARCH_SYNONYMS, singularWord as singular } from "@/lib/catalogLexicon";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
export { CATALOG_SEARCH_EVENT };
export function normalizeCatalogTerm(value: unknown) { return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim()
  // Palavras grudadas do jeito que se fala: "xtudo", "xsalada".
  .replace(/\bx(?=(salada|salda|tudo|bacon|egg|frango|calabresa|burguer|burger)\b)/g, "x "); }
function distance(a:string,b:string){if(Math.abs(a.length-b.length)>3)return 99;const r=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=r[0];r[0]=i;for(let j=1;j<=b.length;j++){const o=r[j];r[j]=Math.min(r[j]+1,r[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=o}}return r[b.length]}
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
// Jeito de falar que não está escrito no cadastro ("refri", "x-salada", "cachorro quente"): vira um grupo do cardápio,
// com os demais termos ainda exigidos. Não cria produto: se o cardápio não tem, a lista continua vazia.
const FILLER=new Set(["com","de","da","do","um","uma","o","a","e","quero","queria","tem","voces","me","ver","algum","alguma"]);
const textOf=(p:Product)=>normalizeCatalogTerm([p.name,p.description,(p.detailsItems??[]).join(" "),p.category].join(" "));
// Cachorro-quente pelo que é vendido (categoria, nome ou composição do combo), não por levar salsicha dentro.
const HOTDOG=(p:Product)=>p.category==="hotdogs"||/\bhot ?dogs?\b/.test(textOf(p))||(p.category==="promocoes"&&/\bpure\b|\bpurizin\b|\bpadana\b|\btrembao\b/.test(textOf(p)));
const isBurger=(p:Product)=>p.category!=="bebidas"&&!HOTDOG(p)&&/\b(lanches?|hamburguer\w*|burgers?|pao)\b/.test(textOf(p));
const CONCEPTS:readonly [RegExp,(p:Product)=>boolean][]=[
  [/\b(refrigerantes?|refris?)\b/,p=>p.category==="bebidas"&&/\b(coca|fanta|kuat|guarana|sprite|pepsi|soda)\b/.test(textOf(p))],
  [/\bbebidas?\b/,p=>p.category==="bebidas"],
  [/\b(cachorros? quentes?|dogao|hot ?dogs?)\b/,HOTDOG],
  [/\b(promocao|promocoes|ofertas?)\b/,p=>p.category==="promocoes"],
  [/\b(x|xis) (salada|salda)\b/,p=>isBurger(p)&&/\balface\b/.test(textOf(p))&&/\btomate\b/.test(textOf(p))],
  [/\b(x|xis) (tudo|burguer|burger)\b/,isBurger],
  [/\b(x|xis)(?= \w)/,isBurger],
  [/\blanches?\b(?= (com )?\w)/,isBurger],
];
export function conceptSearch(products:Product[],raw:string):Product[]|null{
  const q=searchIntent(raw).positive;
  const found=CONCEPTS.find(([pattern])=>pattern.test(q));
  if(!found)return null;
  const terms=q.replace(found[0]," ").split(" ").filter(w=>w&&!FILLER.has(w)).map(w=>SEARCH_SYNONYMS[w]??singular(w));
  return products.filter(p=>found[1](p)&&terms.every(term=>textOf(p).split(" ").some(token=>token===term||(term.length>=4&&token.startsWith(term)))));
}
/** O que se procura na busca e não é comida: diz onde resolver em vez de só "não achei". */
export function searchNotAProduct(raw:string):string|null{
  const q=normalizeCatalogTerm(raw);
  if(/\b(cupom|cupons|desconto)\b/.test(q))return "Cupom não é item do cardápio: digite o código ao finalizar o pedido.";
  if(/\b(natal|feriado|horario|horarios|abre|aberto)\b/.test(q))return "A busca é do cardápio. Para horários e datas, pergunte ao Bão.";
  return null;
}
export function rankCatalogProducts(products:Product[],raw:string):Product[]{
  const found=rankWords(products,raw);if(found.length)return found;
  // "tem uai?", "me vê um trem aí": o jeito de pedir não é parte do nome. Só se tenta quando a frase inteira não achou nada.
  const asked=normalizeCatalogTerm(raw).split(" ").filter(word=>!SPOKEN.has(word)).join(" ");
  return asked&&asked!==normalizeCatalogTerm(raw)?rankWords(products,asked):found;
}
const SPOKEN=new Set("tem temos voce voces vc vcs qro quero queria gostaria pedir manda mandar ve me da um uma uns umas ai o a os as pra pro para por favor pfv hoje hj algo alguma algum coisa com de que e gelado gelada meu minha".split(" "));
function rankWords(products:Product[],raw:string):Product[]{const direct=rankExact(products,raw);if(direct.length)return direct;const concept=conceptSearch(products,raw);if(concept?.length)return concept;const fixed=correctQuery(raw,products);return fixed.changed?rankExact(products,fixed.query):direct}
function rankExact(products:Product[],raw:string){return products.map((product,index)=>({product,index,score:catalogSearchScore(product,raw)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.product)}

/** "Você quis dizer…?": só quando a escrita não bate direto e há um nome parecido com resultado. Nunca troca sozinho. */
export function didYouMean(products:Product[],raw:string):{query:string;label:string}|null{
  const q=searchIntent(raw).positive;
  if(q.length<3||searchNotAProduct(q)||rankExact(products,q).length)return null;
  const typed=q.replace(/\bsalda\b/g,"salada");
  // Jeito de falar que o cardápio já atende ("x tudo") não é erro.
  if(typed===q&&conceptSearch(products,q)?.length)return null;
  const fixed=correctQuery(typed,products);
  const near=fixed.changed?fixed.query:typed!==q?typed:suggestCatalogQueries(products,q,1)[0];
  const query=near?normalizeCatalogTerm(near):"";
  if(!query||query===q||!rankCatalogProducts(products,query).length)return null;
  const label=query.replace(/^x (\w)/,(_,c:string)=>`X-${c.toUpperCase()}`).replace(/^./,c=>c.toUpperCase());
  return{query,label};
}

/** "lanche sem cebola": separa o que não traz o item na composição publicada do que deixa retirar.
 * Não é garantia de ausência (alergia se confirma com a equipe); item sem composição publicada fica fora. */
export function restrictionSearch(products:Product[],raw:string):{term:string;free:Product[];removable:Product[]}|null{
  const{positive,without}=searchIntent(raw);
  if(without.length!==1||/\bcom\b/.test(positive))return null;
  const term=singular(without[0]);
  const subject=positive.replace(/\b(lanche|lanches|hamburguer|hamburgueres|burger|burgers)\b/g,"").trim();
  const generic=subject!==positive;
  const food=products.filter(p=>p.category!=="bebidas"&&!p.bundleItems?.length&&p.category!=="promocoes"&&p.category!=="combos");
  const base=subject?rankCatalogProducts(food,subject):generic?food.filter(isBurger):food;
  const has=(text:string)=>text.split(" ").some(word=>singular(word)===term);
  const free:Product[]=[],removable:Product[]=[];
  for(const product of base){
    // Só afirma "sem" sobre lista de ingredientes publicada; descrição solta não prova composição.
    if(!product.detailsItems?.length)continue;
    const composition=normalizeCatalogTerm([...product.detailsItems,product.description].join(" "));
    if(!has(composition))free.push(product);
    else if((product.removableIngredients??[]).some(item=>has(normalizeCatalogTerm(item.label))))removable.push(product);
  }
  return{term:without[0],free,removable};
}
