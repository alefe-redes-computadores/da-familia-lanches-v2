const fs=require('fs');const s=fs.readFileSync('src/components/admin/DeliveryRatesAdmin.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV04:',l)};
ok('resumo com taxa padrão e bairros cadastrados',s.includes('<span>Taxa padrão</span>')&&s.includes('{rates.length} bairros')&&s.includes('Para revisar antes de publicar')&&s.includes('Taxas zeradas')); // contagem uma vez só; cartão extra apenas com pendência
ok('aviso repetido de taxas zeradas removido',!s.includes('r97RateReview'));
ok('busca, filtro de zeradas e edição por toque preservados',s.includes('Buscar bairro')&&s.includes('Taxas zeradas')&&s.includes('setEditingKey(item._key)'));
ok('publicação e confirmação de remoção preservadas',s.includes('Taxas de entrega publicadas.')&&s.includes('removeConfirmKey'));
ok('bairros semelhantes não são fundidos',!/Alto Colina[\s\S]{0,40}Alto da Colina/.test(s));
console.log(`DV04 — ${n} contratos OK`);
