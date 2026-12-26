require("./lib/feature-source.cjs");
// Bão — proteção permanente de linguagem e composição: texto de gente, sem termos internos, aviso de alergia uma vez, tipografia mínima.
// Evita que futuras engenharias reintroduzam o tom de auditoria ("composição publicada", "sem confirmação no cardápio", "não prova que…").
'use strict';
const fs=require('fs'),assert=require('assert');
const files=['src/lib/baoConversation.ts','src/lib/baoOrderStatus.ts','src/lib/baoVoice.ts','src/components/layout/DFLAssistOffers.tsx','src/components/layout/DFLAssistHelpDesk.tsx','src/components/layout/DFLAssist.tsx'];
const stripComments=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:])\/\/.*$/gm,'$1');
const BANNED=[/composi[çc][ãa]o publicada/i,/sem confirma[çc][ãa]o no card[áa]pio/i,/n[ãa]o prova que/i,/\bpayload\b/i,/\bfallback\b/i,/\bendpoint\b/i,/\bfirestore\b/i,/\bautoridade\b/i,/\brevis[ãa]o\b.*\bcat[áa]logo\b/i,/\bcontrato\b/i,/\bevid[êe]ncia\b/i];
for(const f of files){
  const src=stripComments(fs.readFileSync(f,'utf8'));
  // só literais de texto (aspas e crases) e texto JSX entre tags
  const literals=[...src.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`|>([^<>{}\n]{3,})</g)].map(m=>m[1]??m[2]??m[3]).filter(t=>/[a-zà-ú]{3,}\s+[a-zà-ú]{2,}/i.test(t));
  for(const text of literals)for(const re of BANNED){
    assert(!re.test(text),`${f}: termo interno em texto para o cliente: "${text.slice(0,90)}" (${re})`);
  }
}
// O aviso de alergia existe, é curto e a tela o mostra uma única vez por conversa (primeira resposta que o exige).
const conv=fs.readFileSync('src/lib/baoConversation.ts','utf8'),ui=fs.readFileSync('src/components/layout/DFLAssistOffers.tsx','utf8');
assert(/BAO_ALLERGY_NOTE = "Em caso de alergia, confirme com a equipe\./.test(conv));
assert(/firstNoteIndex/.test(ui)&&/index === firstNoteIndex/.test(ui),'aviso de alergia só na primeira resposta que o exige');
// Ação certa para a intenção entendida: retirar/adicionar ingrediente leva a "Personalizar", não a um botão genérico.
// AX48: a ação vai como `action` do componente único de produto; o contrato (rótulo e nome acessível) é o mesmo.
assert(/>Personalizar<\/>/.test(ui)&&/aria: `Personalizar \$\{product\.name\}`/.test(ui)&&!/Personalização disponível/.test(ui),'cartão sem repetir o que a frase já diz; pergunta de retirada oferece Personalizar');
// Tipografia e CSS do Bão: nada abaixo de 12 px, sem !important, sem sublinhado, ícones Lucide.
const css=fs.readFileSync('src/components/layout/DFLAssist.module.css','utf8');
for(const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g))assert(Number(m[1])>=12,'fonte abaixo de 12px no Bão: '+m[0]);
assert(!/!important/.test(css),'sem !important no CSS do Bão');
assert(!/text-decoration:\s*underline/.test(css),'sem links sublinhados no Bão');
assert(/from "lucide-react"/.test(ui),'ícones Lucide');
// Autoridade única: o Bão não tem cadastro paralelo de ingredientes/regras; lê o mesmo catálogo publicado (e a mesma regra de retirada do Admin) que a vitrine.
const hook=fs.readFileSync('src/hooks/useCatalog.ts','utf8');
assert(/useCatalog\(\{ sellable: true, withRelations: true \}\)/.test(ui)&&/permittedRemovals:p=>p\.removableIngredients/.test(hook),'Bão consulta o catálogo compartilhado e a retirada cadastrada no Admin');
assert(!/\b(?:INGREDIENTS|INGREDIENTES|REMOVABLE|removiveis)\s*[:=]\s*[\[{]/i.test(ui+conv),'sem tabela própria de ingredientes no Bão');
console.log('OK Bão: linguagem humana, aviso único, ação contextual e tipografia protegidos');
