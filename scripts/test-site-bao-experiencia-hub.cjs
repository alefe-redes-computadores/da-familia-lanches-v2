// Bão — experiência definitiva evoluída SOBRE o assistente existente (um único assistente, mesmos motores e proteções).
const fs=require('fs'),assert=require('assert');
const a=fs.readFileSync('src/components/layout/DFLAssist.tsx','utf8'),css=fs.readFileSync('src/components/layout/DFLAssist.module.css','utf8'),help=fs.readFileSync('src/components/layout/DFLAssistHelpDesk.module.css','utf8');
// identidade e casca
assert(/<strong>Bão<\/strong>/.test(a)&&/Que bão ter você por aqui!/.test(a)&&/Sparkles/.test(a),'cabeçalho do Bão (Lucide Sparkles)');
assert(/data-bao="true" role="dialog" aria-modal="true" aria-label="DFL Assist"/.test(a),'mesma janela de diálogo, marcada como casca Bão');
assert(!/<Bot /.test(a),'ícone legado removido');
// preservação: motores, foco, rolagem e atendimento
for(const k of ['DFLAssistOffers','DFLAssistWalkthrough','DFLAssistHelpDesk','acquireCommerceScrollLock','shouldOpenAssistGuide','businessWhatsAppUrl'])assert(a.includes(k),'preservado: '+k);
assert(/não confirma nem cria um pedido/.test(a),'WhatsApp segue sendo atendimento, nunca pedido');
// absorção: um só bloco de ajuda; retomada contextual da sacola
assert((a.match(/<details className=\{styles\.assistMore\}>/g)||[]).length===1&&/<summary>Mais ajuda<\/summary>/.test(a)&&!/Outras ações|Ajuda e passo a passo/.test(a),'ajuda absorvida em um único bloco');
assert(/cartUnits>0&&<button type="button" className=\{styles\.baoResume\}/.test(a)&&/Continue sua compra/.test(a),'retomada da sacola só quando há itens (contagem real, sem valores)');
// dois assistentes concorrentes não existem
const assistants=fs.readdirSync('src/components/layout').filter(f=>/^(Bao|Bão)[A-Za-z]*\.tsx$/.test(f));assert.deepEqual(assistants,[],'não existe segundo assistente');
// tokens e acessibilidade visual
assert(/\.panel\[data-bao\]\{--bao-bg:#141210/.test(css)&&/--bao-gold:#f9be43/.test(css),'tokens Bão');
assert(/\.panel\[data-bao\] \.header\{position:sticky/.test(css),'cabeçalho opaco e fixo');
assert(!/font-size:(?:[0-9]|1[01])(?:\.\d+)?px/.test(css.slice(css.indexOf('ONE · Bão'))),'fonte mínima 12px nas regras do Bão');
assert(/:global\(\[data-bao\]\) \.help\{/.test(help),'ajuda herda o tema do Bão');
console.log('OK Bão: hub dark premium sobre o assistente único, motores e proteções preservados');
