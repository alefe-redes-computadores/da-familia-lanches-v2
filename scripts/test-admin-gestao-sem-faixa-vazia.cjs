const fs=require('fs');
const page=fs.readFileSync('src/app/admin/page.tsx','utf8');
const css=fs.readFileSync('src/app/admin/admin.module.css','utf8');
if(page.includes('managementContext')||css.includes('managementContext')) throw new Error('faixa "GESTÃO DA LOJA" duplicada (texto de 7px) voltou');
if(!page.includes('isOrderTab && (')) throw new Error('busca do desktop deve continuar nas abas de pedidos');
console.log('Gestao sem faixa vazia: OK');
