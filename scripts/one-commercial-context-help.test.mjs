import {registerHooks} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
registerHooks({resolve(specifier,context,next){
 if(specifier.startsWith('@/'))return next(new URL('../src/'+specifier.slice(2)+'.ts',import.meta.url).href,context);
 if(specifier.startsWith('./')&&context.parentURL?.endsWith('.ts')&&!/\.[a-z]+$/.test(specifier))return next(specifier+'.ts',context);
 return next(specifier,context);
}});
const {resolveCommercialContextHelp}=await import('../src/lib/one/commercialContextHelp.ts');
const {confirmedCartSubtotal,reconcileCartCatalog,cartCatalogSignature}=await import('../src/lib/cartCatalogReconciliation.ts');
const p=(id,name,price,category='tradicionais',extra={})=>({id,name,price,category,description:'',disponivel:true,image:'',...extra});
const uai=p('uai','Uai',59.99,'tradicionais',{detailsItems:['Carne','Queijo']});
const trem=p('trem','Trem',30,'tradicionais',{detailsItems:['Frango']});
const small=p('fanta','Fanta',10,'bebidas');
const exact=p('coca','Coca',10.01,'bebidas');
const combo=p('family','Combo Família',50,'combos',{bundleItems:[{productId:uai.id,quantity:4}]});
const products=[uai,trem,small,exact,combo];
const item={...uai,cartId:'uai|||regular',quantity:1,selectedAddons:[],observation:''};
const settings={freeDeliveryEnabled:true,globalMinimum:70,neighborhoodMinimum:0,freeNeighborhoods:[]};
const ctx={products,catalogConfirmed:true,cart:[item],confirmedSubtotal:59.99,commercial:settings,mode:'delivery',district:'',shop:{confirmed:true,publicFactsConfirmed:true,isOpen:true,mode:'auto'},origin:'insta'};
test('one current commercial context; cents and no duplicate purchase',()=>{
 const q='Quanto falta para o frete grátis?';
 const a=resolveCommercialContextHelp(q,ctx);
 assert.match(a.guidance,/10,01/);assert.match(a.guidance,/Coca/);assert.doesNotMatch(a.guidance,/Fanta|Combo Família/);
 assert.match(a.caution,/endereço/);
 const earned=resolveCommercialContextHelp('Já consegui o frete grátis?',{...ctx,confirmedSubtotal:70});
 assert.match(earned.guidance,/já alcançou/);assert.doesNotMatch(earned.guidance,/Coca/);
 assert.match(resolveCommercialContextHelp(q,{...ctx,confirmedSubtotal:null}).guidance,/confirmados/);
 assert.match(resolveCommercialContextHelp(q,{...ctx,commercial:null}).title,/não confirmada/);
 assert.match(resolveCommercialContextHelp(q,{...ctx,commercial:{...settings,freeNeighborhoods:['Centro']}}).title,/bairro/);
 assert.match(resolveCommercialContextHelp(q,{...ctx,mode:'pickup'}).title,/Retirada/);
});
test('published catalog, coupon origin not entitlement, payment and schedule',()=>{
 const a=resolveCommercialContextHelp('Qual a diferença entre Uai e Trem?',ctx);
 assert.match(a.guidance,/59,99/);assert.match(a.guidance,/Carne, Queijo/);assert.match(a.guidance,/Frango/);
 assert.match(resolveCommercialContextHelp('Qual a diferença entre Uai e Trem?',{...ctx,catalogConfirmed:false}).title,/indisponível/);
 assert.match(resolveCommercialContextHelp('Cheguei pelo Instagram e tenho um cupom',ctx).caution,/não autoriza/);
 assert.match(resolveCommercialContextHelp('Quais formas de pagamento estão disponíveis?',ctx).guidance,/Pix, Cartão, Dinheiro/);
 assert.match(resolveCommercialContextHelp('Posso agendar para amanhã?',ctx).caution,/não garante/);
 assert.match(resolveCommercialContextHelp('Somos cinco pessoas e uma não quer bacon',ctx).guidance,/separadamente/);
});
test('cart confirmed subtotal shares the review signature, including composition; no historical rewrite',()=>{
 assert.equal(confirmedCartSubtotal([item],products,[],true,false),59.99);
 const current={...uai,price:60,detailsItems:['Carne']};
 const changed=[current,...products.slice(1)];
 assert.equal(confirmedCartSubtotal([item],changed,[],true,false),null);
 const review=reconcileCartCatalog([item],new Map(changed.map(p=>[p.id,p])),[]);
 assert.equal(review.originalSignature,cartCatalogSignature([item]));
 assert.equal(review.next[0].price,60);assert.equal(item.price,59.99);
 assert.equal(confirmedCartSubtotal(review.next,changed,[],true,false),60);
 assert.equal(confirmedCartSubtotal([item],products.map(p=>p.id==='uai'?{...p,detailsItems:['Carne']}:p),[],true,false),null);
 assert.equal(confirmedCartSubtotal([item],products,[],false,false),null);
});

test('review asks only for what matters to the buyer and names the change', () => {
 const index = list => new Map(list.map(p => [p.id, p]));
 const technical = reconcileCartCatalog([item], index(products.map(p => p.id === 'uai' ? { ...p, description: 'outro texto', name: p.name } : p)), []);
 assert.ok(technical === null || technical.material === false);
 const older = { ...item }; delete older.detailsItems; delete older.includedExtras; delete older.bundleItems;
 assert.equal(reconcileCartCatalog([older], index(products), [])?.material ?? false, false);
 const price = reconcileCartCatalog([item], index(products.map(p => p.id === 'uai' ? { ...p, price: 61 } : p)), []);
 assert.equal(price.material, true);
 assert.match(price.changes.join(' '), /de R\$ 59,99 para R\$ 61,00/);
});
