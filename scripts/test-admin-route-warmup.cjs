'use strict';
/** Aquecimento das rotas de pedido: so GET sem credenciais, nunca POST, e ligado no painel. */
const fs = require('node:fs');
const assert = require('node:assert/strict');
let n = 0; const ok = (c, l) => { assert.ok(c, l); n++; };
const hook = fs.readFileSync('src/hooks/useAdminRouteWarmup.ts', 'utf8');
ok(!/method:\s*"POST"|method:\s*"PUT"|method:\s*"PATCH"|method:\s*"DELETE"/.test(hook), 'aquecimento nunca escreve');
ok(/method: "GET"/.test(hook) && /credentials: "omit"/.test(hook), 'GET sem credenciais');
for (const r of ['accept', 'relay', 'confirm-pix']) ok(hook.includes(`/api/admin/orders/${r}`), 'aquece ' + r);
ok(/visibilityState !== "visible"/.test(hook), 'so aquece com a aba visivel');
ok(/ADMIN_WARMUP_MIN_GAP_MS = 300_000/.test(hook) && /ADMIN_WARMUP_INTERVAL_MS = 600_000/.test(hook), 'frequencia limitada (FIN03: 5m gap / 10m intervalo)');
ok(/newOrders > previousNew\.current/.test(hook), 'aquece quando chega pedido novo');
const page = fs.readFileSync('src/app/admin/page.tsx', 'utf8');
ok(/useAdminRouteWarmup\(counts\.pendentes\)/.test(page), 'painel liga o aquecimento');
// as rotas continuam exigindo autenticacao para qualquer escrita
const accept = fs.readFileSync('src/app/api/admin/orders/accept/route.ts', 'utf8');
ok(!/export async function GET/.test(accept), 'accept nao responde a GET');
const confirm = fs.readFileSync('src/app/api/admin/orders/confirm-pix/route.ts', 'utf8');
ok(/export async function GET\(req:NextRequest\)\{[\s\S]{0,200}(401|authenticate|bearer)/i.test(confirm), 'confirm-pix GET exige autenticacao');
console.log(`test-admin-route-warmup: ${n} checks PASS`);
