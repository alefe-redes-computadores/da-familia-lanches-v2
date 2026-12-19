const fs=require('fs');
const o=fs.readFileSync('src/app/api/orders/route.ts','utf8');
if(!/finishRouteTrace\(trace,known\?"degraded":"error"/.test(o)||!/known\?"BUSINESS_REJECTION"/.test(o)) throw new Error('recusa de negocio do pedido ainda vira erro de servidor');
const c=fs.readFileSync('src/app/api/admin/catalog/route.ts','utf8');
if(!/if\(client\.has\(code\)\|\|removalError\)console\.warn/.test(c)) throw new Error('recusa esperada do catalogo ainda vira erro');
if(!/else console\.error\("\[api\/admin\/catalog\]",error\)/.test(c)) throw new Error('falha real do catalogo deixou de ser erro');
console.log('Observabilidade: recusas esperadas viram aviso, falhas reais continuam erro OK');
