const fs=require('fs');const s=fs.readFileSync('src/components/admin/StoreOperationAdmin.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV03:',l)};
ok('estado repetido removido',!s.includes('r93OpPulse')&&!s.includes('r95CloudNotice'));
ok('estado único com situação publicada',s.includes('Estado efetivo')&&s.includes('Configuração publicada')&&s.includes('Alterações ainda não publicadas'));
// Sem confirmação na nuvem, o aviso padrão toma o lugar do quadro: o fato é dito uma vez (R19 C01/C08).
ok('falha de confirmação dita uma vez',(s.match(/não confirmad/gi)||[]).length===0&&s.includes('{storeError?<DflNotice')&&(s.match(/<DflNotice/g)||[]).length===1);
ok('modos preservados',['force_open','force_closed','platforms_pickup_only','auto'].every(m=>s.includes(m)));
ok('agenda, exceções e avisos preservados',s.includes('Agenda semanal')&&s.includes('Feriados e dias aspeciais'.replace('aspeciais','especiais'))&&s.includes('Avisos temporários'));
console.log(`DV03 — ${n} contratos OK`);
