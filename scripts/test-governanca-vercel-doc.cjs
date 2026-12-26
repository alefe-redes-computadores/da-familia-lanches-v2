const fs=require('fs'),assert=require('assert');
const t=fs.readFileSync('docs/DFL-GOVERNANCA-VERCEL-E-HML-20261221.md','utf8');
for(const k of ['[hml]','Ignored Build Step','Não liberado','create_deployment'])assert(t.includes(k),'falta: '+k);
assert(!/(eyJ[A-Za-z0-9_-]{20,}|sk_[a-z]+_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,})/.test(t),'documento não pode conter segredo');
console.log('ok governança vercel');
