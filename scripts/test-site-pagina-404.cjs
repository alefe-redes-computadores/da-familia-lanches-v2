'use strict';
const fs=require('fs'),a=require('assert');
const p=fs.readFileSync('src/app/not-found.tsx','utf8'),c=fs.readFileSync('src/app/not-found.module.css','utf8'),b=fs.readFileSync('src/app/NotFoundAssistButton.tsx','utf8');
a.ok(p.includes('Uai, pegamos a estrada errada!')&&p.includes('Voltar pro cardápio')&&b.includes('Me ajuda a encontrar'),'404 com a voz da marca e duas saídas');
a.ok(p.includes('robots: { index: false }'),'404 não indexável');
a.ok(/dfl:assist-open/.test(b),'abre o Bão pelo evento já existente');
a.ok([...c.matchAll(/font-size:(\d+)px/g)].every(m=>Number(m[1])>=12),'fonte mínima 12px');
a.ok(/persist/.test(fs.readFileSync('src/store/cart.store.ts','utf8')),'a promessa "carrinho guardado" é verdadeira (store persistida)');
console.log('ok pagina 404');
