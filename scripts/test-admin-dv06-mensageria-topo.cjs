const fs=require('fs');const s=fs.readFileSync('src/components/admin/MessagingCenterAdmin.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV06:',l)};
// O título já está no cabeçalho da seção ("Mensageria"): repetir dentro do cartão era redundância.
ok('topo enxuto: consulta + proteção, sem título repetido',!s.includes('<h3>Mensageria</h3>')&&s.includes('Consultar mensagens')&&s.includes('Reenvio protegido'));
ok('sem rótulo técnico DFL 360 no topo',!s.includes('OPERAÇÃO · DFL 360'));
ok('consulta sob demanda (sem polling)',!/setInterval\s*\(|onSnapshot\s*\(/.test(s));
ok('fila não é entrega continua explicado',s.includes('Fila não é confirmação de entrega'));
ok('reenvio manual segue protegido',s.includes('Reenvio manual OFF até homologação')&&s.includes('confirmRetry === item.id'));
ok('diagnóstico avançado recolhido',s.includes('Diagnóstico avançado'));
console.log(`DV06 — ${n} contratos OK`);
