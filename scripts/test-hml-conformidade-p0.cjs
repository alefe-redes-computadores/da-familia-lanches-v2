// P0 da homologação: ambiente HML identificável, versão real do build, Centro com diagnóstico e pedidos sem depender de índice.
const fs=require('fs'),assert=require('assert');
const r=p=>fs.readFileSync(p,'utf8');
const bi=r('src/lib/buildInfo.ts'),strip=r('src/components/layout/HmlEnvironmentStrip.tsx'),shell=r('src/components/layout/AppShell.tsx'),next=r('next.config.ts'),css=r('src/components/layout/HmlEnvironmentStrip.module.css');
// R01: faixa só em HML, persistente no shell comercial, sem texto de produção.
assert(/process\.env\.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION/.test(bi)&&/IS_HML = hmlFlag === '1'/.test(bi)&&/typeof process !== 'undefined'/.test(bi),'buildInfo seguro sem process');
assert(/if \(!IS_HML\) return null/.test(strip),'faixa não renderiza fora da HML');
assert(shell.includes('<HmlEnvironmentStrip />'),'faixa montada no shell');
assert(/font-size:12px/.test(css)&&!/!important/.test(css),'fonte mínima 12px, sem !important');
// R02: SHA vem do metadado do build, nunca fixa.
assert(/NEXT_PUBLIC_DFL_BUILD_SHA:\s*process\.env\.VERCEL_GIT_COMMIT_SHA/.test(next));
assert(!/[0-9a-f]{12,40}/.test(bi.replace(/process\.env\.[A-Z_]+/g,'')),'sem hash fixo');
assert(r('src/components/home/CustomerAppCenter.tsx').includes('buildLabel()'),'versão visível em Sobre');
// R03: Centro explica a negação sem ampliar permissão.
const c=r('src/components/hml/HmlCenter.tsx');
assert(c.includes('Esta conta não administra o Centro')&&c.includes('BUILD_SHA'));
assert(/isAdminEmail\(claims\.email\)/.test(r('src/app/api/internal/hml-seed/route.ts')),'rota continua exigindo administrador');
// R04: consulta de pedidos tem caminho sem índice composto.
const h=r('src/hooks/useCustomerOrders.ts');
assert(h.includes('failed-precondition')&&h.includes('fallbackUids'),'fallback por índice ausente');
assert(h.includes('where("userId","==",uid),limit(FALLBACK_LIMIT)'),'fallback só por userId (escopo da conta)');
assert(strip.includes('data-dfl-hml-pill')&&/z-index:2147483000/.test(css)&&/pointer-events:none/.test(css),'selo HML sobre modais de tela cheia, sem capturar toque');
assert(/IS_HML&&\(r as/.test(h),'contingência de pedidos só em HML (produção intacta)');
assert(h.includes('FALLBACK_LIMIT=200')&&h.split('limit(FALLBACK_LIMIT)').length>=4,'contingência com teto de leituras');
console.log('ok hml conformidade P0');
