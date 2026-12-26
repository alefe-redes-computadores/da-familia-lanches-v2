require("./lib/feature-source.cjs");
// Bão — experiência definitiva evoluída SOBRE o assistente existente: um único assistente, conversa orientada por intenção,
// mesmos motores (intenção, recomendação, ajuda, fatos da loja, carrinho) e mesmas proteções.
const fs=require('fs'),assert=require('assert');
const r=p=>fs.readFileSync(p,'utf8');
const shell=r('src/components/layout/DFLAssist.tsx'),conv=r('src/components/layout/DFLAssistOffers.tsx'),css=r('src/components/layout/DFLAssist.module.css')+r('src/components/ui/bao/BaoControls.module.css'),help=r('src/components/layout/DFLAssistHelpDesk.tsx');
// identidade única: só "Bão" visível, sem repetir "DFL Assist" na casca
assert(/<strong>Bão<\/strong>/.test(shell)&&/Seu assistente de compras/.test(shell)&&/O que tá dando vontade hoje\?/.test(conv)&&/Sparkles/.test(shell),'cabeçalho do Bão (Lucide)');
assert(!/>DFL Assist</.test(shell)&&!/<Bot /.test(shell),'sem identidade duplicada nem ícone legado');
assert(/data-bao="true" data-tour=\{tour\} role="dialog" aria-modal="true"/.test(shell),'mesma janela de diálogo');
// cabeçalho fixo; só o corpo rola (nada se sobrepõe ao conteúdo)
assert(/\.panel\{[^}]*display:flex;flex-direction:column[^}]*overflow:hidden/.test(css)&&/\.header\{flex:none/.test(css)&&/\.body\{flex:1;min-height:0;overflow-y:auto/.test(css)&&/\.composerWrap\{flex:none/.test(css),'cabeçalho e campo fixos, corpo rolável');
assert(!/position:sticky/.test(css),'sem cabeçalho sobreposto na rolagem');
// tema coerente por tokens e LEGÍVEL (contraste WCAG AA), sem congelar a paleta: o tema pode evoluir (claro ou escuro) desde que mantenha legibilidade.
// Os tokens do Bão podem apontar para os tokens do app; o contraste é medido no valor final.
const globals=require('fs').readFileSync('src/app/globals.css','utf8');
const full=h=>h.length===4?'#'+[...h.slice(1)].map(c=>c+c).join(''):h;
const tok=n=>{const m=css.match(new RegExp('--bao-'+n+':(#[0-9a-fA-F]{6}|var\\((--ui-[a-z0-9-]+)\\))'));assert(m,'token --bao-'+n+' definido');if(!m[2])return m[1];const g=globals.match(new RegExp(m[2]+':(#[0-9a-fA-F]{3,6})'));assert(g,'token '+m[2]+' definido');return full(g[1])};
const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((m,n)=>n-m);return (x+.05)/(y+.05)};
for(const [fg,bg] of [['text','bg'],['text','surface'],['muted','bg'],['muted','surface'],['accent','surface'],['gold-ink','gold']])assert(ratio(tok(fg),tok(bg))>=4.5,'contraste AA '+fg+' sobre '+bg+': '+ratio(tok(fg),tok(bg)).toFixed(2));
// conversa orientada por intenção, com motores preservados
for(const k of ['mergeBaoTurn','selectContextDecision','projectDeliveryBenefit','catalogDrinkPresence','baoVoice','baoOffers(','prepareDFLRecommendationCatalog','resolveDFLAssistHelp','resolveBusinessHelp','selectSmartCartSuggestions','confirmedProducts','businessWhatsAppUrl','suggestCatalogQueries'])assert(conv.includes(k),'motor preservado: '+k);
// AX48: a foto passou à autoridade única de produto; sem foto não sobra quadro.
const card=r('src/components/ui/bao/BaoProduct.tsx');
assert(/media \? <span/.test(card)&&/data-media=/.test(card)&&!/UtensilsCrossed/.test(card)&&!/>DFL<\/span>/.test(conv),'sem foto não há quadro vazio nem sigla no lugar');
// A abertura da resposta passou a sair de lib/baoTone (voz configurável, ER22); a redação padrão é a mesma.
// Protótipos "Experience Gold": o título responde com o nome do item, no tom escolhido no Admin (não há mais abertura genérica).
assert(/baoHeadline\(ctx, first, knowledge\?\.voice\?\.tone/.test(conv)&&/Dá para pedir/.test(r('src/lib/baoOffers.ts'))&&/suggestBaoNext/.test(conv)/* BC12: os próximos passos saem do estado da conversa, não de uma lista fixa */&&/Sua sacola/.test(conv)&&/Quer completar seu pedido\?/.test(conv),'resposta, refino e continuidade do carrinho');
assert(/kind !== "upsell"/.test(conv),'complemento não promete preço de oferta que o carrinho não reproduz');
// divulgação progressiva: sem formulário de filtros, 1 recomendação + "ver mais"
assert(/helpOpen/.test(conv)&&/styles\.helpMenu/.test(conv)&&/Nova conversa/.test(conv)&&/Falar com a equipe pelo WhatsApp/.test(conv),'ajuda, WhatsApp e reinício agrupados discretamente; aviso institucional só quando a ajuda é aberta');
assert(/<BaoMeter tone="goal"/.test(conv)&&/<progress[^>]*max=\{100\}/.test(r('src/components/ui/bao/BaoKit.tsx'))&&/diagnoseBaoEmpty/.test(conv)&&/baoContinuityNote/.test(conv)&&/baoDeliveryEconomy/.test(conv),'progresso real, diagnóstico e transparência de intenção nova');
assert(!/text-decoration:underline/.test(css),'sem links sublinhados');
assert(!/peopleStepper|Orçamento \(R\$\)|Refinar minha escolha|advancedSection|type="checkbox"/.test(conv),'sem formulário de filtros');
// A segunda opção aparece em uma linha ("Outra opção"); o restante continua sob demanda.
assert(/rest\.length > 1 && !showAll/.test(conv)&&/baoAlternative/.test(conv)&&/offers\s*\)?[^;]*6/.test(conv)||/recommendDFLProducts\(products, \{ query, sort \}, 6/.test(conv),'uma recomendação principal e o restante sob demanda');
// proteções
assert(/não confirma nem cria um pedido/.test(conv)&&/NÃO garante ausência no preparo/.test(conv),'WhatsApp só atendimento; aviso de restrição alimentar');
assert(/channelSentence/.test(help)&&/voice/.test(help)&&/baoVoice/.test(conv)&&/whatsappState/.test(help),'canais oficiais, voz do Bão e estado do WhatsApp preservados');
for(const k of ['acquireCommerceScrollLock','shouldOpenAssistGuide','DFLAssistWalkthrough','Escape'])assert(shell.includes(k),'preservado: '+k);
assert(fs.readdirSync('src/components/layout').filter(f=>/^(Bao|Bão)[A-Za-z]*\.tsx$/.test(f)).length===0,'não existe segundo assistente');
assert(!/font-size:(?:[0-9]|1[01])(?:\.\d+)?px/.test(css),'fonte mínima 12px');
console.log('OK Bão: conversa contextual sobre o assistente único, motores e proteções preservados');
