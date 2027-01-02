// Identidade única: o cliente só conhece "Bão". Nenhum texto público (visível, aria-label, title) pode dizer "DFL Assist".
// Identificadores internos (DFLAssist*.tsx, evento dfl:assist-open) permanecem por compatibilidade.
const assert=require('assert'),fs=require('fs'),path=require('path');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const files=walk('src').filter(f=>/\.(tsx|ts|css)$/.test(f));
const hits=files.filter(f=>/DFL Assist/.test(fs.readFileSync(f,'utf8')));
assert.deepEqual(hits,[],'"DFL Assist" não pode aparecer em texto de cliente: '+hits.join(', '));
const read=f=>fs.readFileSync(f,'utf8');
const header=read('src/components/layout/Header.tsx'),menu=read('src/components/layout/MobileDrawerMenu.tsx'),nudge=read('src/components/layout/DFLAssistFloatingNudge.tsx');
assert(/aria-label="Abrir o Bão"/.test(header)&&/<small>Bão<\/small>/.test(header),'cabeçalho: botão do Bão');
assert(/<Sparkles [^>]*\/><\/i><span><b>Converse com o Bão<\/b>/.test(menu)&&!/<Bot /.test(menu+header+nudge),'menu e atalhos usam o ícone do Bão, não o robô legado');
assert(/Abrir o Bão para escolher/.test(nudge));
// Menu: um único padrão de linhas compactas (sem cartões grandes) e cabeçalho do item leve.
const css=read('src/components/layout/MobileDrawerMenu.module.css');
assert(/\.drawer \.actionGrid\{display:grid;grid-template-columns:1fr/.test(css)&&/\.drawer \.utility\{display:grid;grid-template-columns:1fr/.test(css),'menu em linhas compactas');
const modal=read('src/components/ui/ProductDetailsModal.tsx'),mcss=read('src/components/ui/ProductDetailsModal.module.css'),base=read('src/components/ui/ModalBase.module.css');
assert(/tone="light"/.test(modal)&&/\.header\[data-tone=light\]\{background:/.test(base),'cabeçalho claro no personalizar');
assert(/<SquareArrowOutUpRight[^>]*aria-hidden="true" \/><span>Ver página do produto<\/span>/.test(modal),'ícone de abrir página só acompanhado do nome da ação (referência aprovada da personalização)');
// Padronização (25/12, pedido do dono; prancha ER03): um só controle de quantidade, redondo, toque de 44px.
assert(/<DflQuantity value=/.test(modal)&&/width:44px;height:44px[^}]*border-radius:50%/.test(read('src/components/ui/form/DflQuantity.module.css')),'controles de adicionais proporcionais (toque de 44px no componente único)');
const mb=read('src/components/ui/ModalBase.tsx');
assert(/data-tone=\{tone \?\? "light"\}/.test(mb),'cabeçalho claro é o padrão de todos os modais de cliente');
// Atualizado (22/12): a confirmação do pedido deixou de ter barra amarela; todos os modais de cliente usam o cabeçalho claro padrão.
assert(/tone="light"/.test(read('src/components/ui/OrderSuccessModal.tsx'))&&!/tone="brand"/.test(read('src/components/ui/OrderSuccessModal.tsx')),'confirmação do pedido usa o cabeçalho claro padrão');
assert(/\$\{itemCount === 1 \? "item" : "itens"\}/.test(read('src/components/ui/CartModal.tsx')),'plural correto: itens');
console.log('OK Bão: identidade única, menu compacto e personalização do item protegidos');
