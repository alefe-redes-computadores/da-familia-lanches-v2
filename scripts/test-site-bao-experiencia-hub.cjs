// Bão — experiência definitiva evoluída SOBRE o assistente existente: um único assistente, conversa orientada por intenção,
// mesmos motores (intenção, recomendação, ajuda, fatos da loja, carrinho) e mesmas proteções.
const fs=require('fs'),assert=require('assert');
const r=p=>fs.readFileSync(p,'utf8');
const shell=r('src/components/layout/DFLAssist.tsx'),conv=r('src/components/layout/DFLAssistOffers.tsx'),css=r('src/components/layout/DFLAssist.module.css'),help=r('src/components/layout/DFLAssistHelpDesk.tsx');
// identidade única: só "Bão" visível, sem repetir "DFL Assist" na casca
assert(/<strong>Bão<\/strong>/.test(shell)&&/Seu assistente de compras/.test(shell)&&/Que bão ter você por aqui!/.test(conv)&&/Sparkles/.test(shell),'cabeçalho do Bão (Lucide)');
assert(!/>DFL Assist</.test(shell)&&!/<Bot /.test(shell),'sem identidade duplicada nem ícone legado');
assert(/data-bao="true" data-tour=\{tour\} role="dialog" aria-modal="true"/.test(shell),'mesma janela de diálogo');
// cabeçalho fixo; só o corpo rola (nada se sobrepõe ao conteúdo)
assert(/\.panel\{[^}]*display:flex;flex-direction:column[^}]*overflow:hidden/.test(css)&&/\.header\{flex:none/.test(css)&&/\.body\{flex:1;min-height:0;overflow-y:auto/.test(css)&&/\.composerWrap\{flex:none/.test(css),'cabeçalho e campo fixos, corpo rolável');
assert(!/position:sticky/.test(css),'sem cabeçalho sobreposto na rolagem');
// tema único (sem mistura de claro/escuro)
assert(!/#fff(?:[^0-9a-f]|$)|#fffaf1|#fff7df|background:white|color:white/i.test(css.replace(/#fff[0-9a-f]{3}/gi,'')),'sem superfícies claras no assistente');
// conversa orientada por intenção, com motores preservados
for(const k of ['mergeBaoTurn','selectContextDecision','projectDeliveryBenefit','catalogDrinkPresence','baoVoice','recommendDFLProducts','prepareDFLRecommendationCatalog','resolveDFLAssistHelp','resolveBusinessHelp','selectSmartCartSuggestions','confirmedProducts','businessWhatsAppUrl','suggestCatalogQueries'])assert(conv.includes(k),'motor preservado: '+k);
assert(/data-photo=/.test(conv)&&!/>DFL<\/span>/.test(conv),'sem foto não há quadro vazio nem sigla no lugar');
assert(/Separei uma opção pra vocês!|Separei uma opção pra você!/.test(conv)&&/Quer refinar sua escolha\?/.test(conv)&&/Sua sacola/.test(conv)&&/Quer completar seu pedido\?/.test(conv),'resposta, refino e continuidade do carrinho');
assert(/kind !== "upsell"/.test(conv),'complemento não promete preço de oferta que o carrinho não reproduz');
// divulgação progressiva: sem formulário de filtros, 1 recomendação + "ver mais"
assert(/helpOpen/.test(conv)&&/styles\.helpMenu/.test(conv)&&/Nova conversa/.test(conv)&&/Falar com a equipe pelo WhatsApp/.test(conv),'ajuda, WhatsApp e reinício agrupados discretamente; aviso institucional só quando a ajuda é aberta');
assert(/<progress max=\{100\}/.test(conv)&&/diagnoseBaoEmpty/.test(conv)&&/describeDroppedBaoContext/.test(conv)&&/baoDeliveryEconomy/.test(conv),'progresso real, diagnóstico e transparência de intenção nova');
assert(!/text-decoration:underline/.test(css),'sem links sublinhados');
assert(!/peopleStepper|Orçamento \(R\$\)|Refinar minha escolha|advancedSection|type="checkbox"/.test(conv),'sem formulário de filtros');
assert(/rest\.length > 0 && !showAll/.test(conv)&&/offers\s*\)?[^;]*6/.test(conv)||/recommendDFLProducts\(products, \{ query, sort \}, 6/.test(conv),'uma recomendação principal e o restante sob demanda');
// proteções
assert(/não confirma nem cria um pedido/.test(conv)&&/NÃO garante ausência no preparo/.test(conv),'WhatsApp só atendimento; aviso de restrição alimentar');
assert(/channelSentence/.test(help)&&/voice/.test(help)&&/baoVoice/.test(conv)&&/whatsappState/.test(help),'canais oficiais, voz do Bão e estado do WhatsApp preservados');
for(const k of ['acquireCommerceScrollLock','shouldOpenAssistGuide','DFLAssistWalkthrough','Escape'])assert(shell.includes(k),'preservado: '+k);
assert(fs.readdirSync('src/components/layout').filter(f=>/^(Bao|Bão)[A-Za-z]*\.tsx$/.test(f)).length===0,'não existe segundo assistente');
assert(!/font-size:(?:[0-9]|1[01])(?:\.\d+)?px/.test(css),'fonte mínima 12px');
console.log('OK Bão: conversa contextual sobre o assistente único, motores e proteções preservados');
