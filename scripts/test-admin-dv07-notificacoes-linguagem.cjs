const fs=require('fs');const s=fs.readFileSync('src/components/admin/AdminNotificationCenter.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV07:',l)};
ok('sem "listener Firestore" na tela',!/listener Firestore|sem listener adicional/.test(s));
ok('sem "Última sync"',!s.includes('Última sync'));
ok('preferências preservadas',['Novo pedido','Pedido pronto','Som e vibração','Silêncio local','Prévia discreta'].every(t=>s.includes(t)));
ok('teste e diagnóstico preservados',s.includes('Enviar notificação de teste')&&s.includes('Permissão do aparelho'));
console.log(`DV07 — ${n} contratos OK`);
