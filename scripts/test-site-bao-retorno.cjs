require("./lib/feature-source.cjs");
// Continuidade Bão → item → sacola: o cliente volta para a mesma conversa e o pedido dele segue para o item.
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path');
function load(file){const src=fs.readFileSync(file,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020',esModuleInterop:true,jsx:'preserve'}}).outputText;const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=(r)=>{if(r.startsWith('@/'))return load(path.resolve('src',r.slice(2))+'.ts');return require(r)};m._compile(out,file);return m.exports}
const {useUIStore}=load(path.resolve('src/store/ui.ts'));
const product={id:'b',name:'Lanche'};
let s=useUIStore.getState();
s.openAssist();assert.equal(useUIStore.getState().assistOpen,true);
useUIStore.getState().openProductFromAssist(product,{observation:'Sem cebola'});
s=useUIStore.getState();assert(s.activeModal==='product-details'&&!s.assistOpen&&s.returnToAssist&&s.productIntent.observation==='Sem cebola','abre o item com o pedido da conversa');
s.closeModal();s=useUIStore.getState();assert(s.assistOpen&&!s.activeModal&&!s.returnToAssist&&s.productIntent===null,'ao fechar o item, volta para o Bão e limpa o pedido');
// item aberto fora do Bão não leva ninguém para o Bão
useUIStore.getState().openModal('product-details',product);useUIStore.getState().closeModal();assert.equal(useUIStore.getState().assistOpen,false);
// do item para a sacola: segue para a sacola e não reabre o Bão depois
useUIStore.getState().openProductFromAssist(product);useUIStore.getState().openModal('cart');useUIStore.getState().closeModal();assert.equal(useUIStore.getState().assistOpen,false,'quem foi para a sacola não é puxado de volta');
// memória da conversa: sobrevive ao Bão fechar e some em "Nova conversa"
const mem=load(path.resolve('src/store/baoSession.ts'));
mem.useBaoMemoryStore.getState().set('turns',[{id:1}]);assert.deepEqual(mem.useBaoMemoryStore.getState().values.turns,[{id:1}]);
mem.useBaoMemoryStore.getState().reset();assert.equal(mem.useBaoMemoryStore.getState().values.turns,undefined);
// fiação: Bão abre o item pelo mesmo caminho único, e o item usa o pedido da conversa sem criar segundo mecanismo de personalização
const assist=fs.readFileSync('src/components/layout/DFLAssist.tsx','utf8'),modal=fs.readFileSync('src/components/ui/ProductDetailsModal.tsx','utf8'),offers=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
assert(/openProductFromAssist\(product, intent\)/.test(assist),'Bão abre o item pelo caminho de retorno');
assert(/productIntent/.test(modal)&&/availableAddonsForProduct\(start, addons\)/.test(modal)&&/addonPolicy\(start\)\.max/.test(modal),'item reaproveita adicionais e limites existentes');
assert(!/addItem\(/.test(offers),'o Bão nunca adiciona à sacola: quem adiciona é o item, com o preço e as regras de sempre');
assert(/useBaoMemory<Turn\[\]>\("turns"/.test(offers)&&/bagMark/.test(offers),'conversa guardada e sacola confirmada na volta');
assert(/matches\.length === 1/.test(modal),'adicional ambíguo (mais de uma correspondência) nunca é escolhido sozinho');
assert(/intent\?\.quantity|productIntent\?\.quantity/.test(modal)&&/Math\.min\(30/.test(modal),'quantidade dita na conversa chega ao item, com o limite de sempre');
console.log('OK Bão: retorno do item para a mesma conversa, pedido levado ao item e memória protegidos');
