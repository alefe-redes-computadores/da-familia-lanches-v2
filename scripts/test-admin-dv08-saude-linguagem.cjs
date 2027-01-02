const fs=require('fs');const h=fs.readFileSync('src/components/admin/OperationHealthAdmin.tsx','utf8');const p=fs.readFileSync('src/app/admin/page.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV08:',l)};
ok('sem código R41 na tela',!h.includes('R41 ·'));
ok('abertura da loja com consulta pendente (sem falso verde)',h.includes('Abertura da loja')&&h.includes('consulta pendente'));
ok('checklist pré-abertura preservado',h.includes('Checklist pré-abertura'));
ok('seções de Saúde preservadas',['OperationHealthAdmin','CustomerExperienceAdmin','FirestoreBudgetAdmin','RelatoriosAdmin'].every(c=>p.includes(`<${c}`)));
console.log(`DV08 — ${n} contratos OK`);
