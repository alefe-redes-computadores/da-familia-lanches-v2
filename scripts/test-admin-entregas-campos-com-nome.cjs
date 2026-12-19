const fs=require('fs');
const s=fs.readFileSync('src/components/admin/DeliveryRatesAdmin.tsx','utf8');
if(!s.includes('placeholder="Nome do bairro" aria-label="Nome do bairro"')) throw new Error('campo Nome do bairro sem nome acessível');
if(!s.includes('aria-label="Taxa do novo bairro em reais"')) throw new Error('campo da taxa sem nome acessível');
console.log('Entregas e taxas: campos com nome acessível OK');
