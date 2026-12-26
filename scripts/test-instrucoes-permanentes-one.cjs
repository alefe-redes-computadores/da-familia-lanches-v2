// Trava as instruções permanentes: AGENTS.md é a fonte canônica; CLAUDE.md só referencia (sem duplicar).
const fs=require('fs'),assert=require('assert');
const a=fs.readFileSync('AGENTS.md','utf8'),c=fs.readFileSync('CLAUDE.md','utf8');
for(const k of ['Fazer funcionar é o mínimo','Régua de satisfação alta','Autonomia proativa','Eficiência','ZERO FALSE GREEN','CLI da Vercel','dfl-finance'])assert(a.includes(k),'AGENTS.md precisa conter: '+k);
assert(/^@AGENTS\.md$/m.test(c),'CLAUDE.md deve importar @AGENTS.md');
assert(c.length<1200,'CLAUDE.md deve ser só ponto de entrada');
assert(!c.includes('Régua de satisfação alta'),'CLAUDE.md não duplica o conteúdo canônico');
console.log('ok instruções permanentes');
