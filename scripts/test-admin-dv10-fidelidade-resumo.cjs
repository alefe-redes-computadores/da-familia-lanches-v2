const fs=require('fs');const s=fs.readFileSync('src/components/admin/RewardsAdmin.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK Fidelidade:',l)};
ok('resumo da regra em frase simples',s.includes('styles.rewardSummary')&&s.includes('pedidos finalizados, o cliente ganha'));
ok('sem "Admin"/"documento" técnico',!s.includes('quando o Admin conclui')&&!s.includes('O documento é único'));
ok('só pedidos Finalizado contam',s.includes('Somente pedidos marcados como Finalizado'));
ok('proteção contra salvar sem confirmar e conflito preservada',s.includes('CAMPAIGN_CHANGED')&&s.includes('loadedFingerprint===null'));
ok('salvar campanha preservado',s.includes('Salvar campanha'));
console.log(`Fidelidade — ${n} contratos OK`);
