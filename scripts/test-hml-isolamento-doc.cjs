const fs=require('fs'),assert=require('assert');
const t=fs.readFileSync('docs/DFL-HML-ISOLAMENTO-CERTIFICACAO-20261221.md','utf8');
for(const k of ['NÃO CERTIFICADO','hmlSynthetic','Admin SDK','38 verificações','ba41cdc7085d','Usuarios','17h37','Reversão','Protection Bypass'])assert(t.includes(k),'falta: '+k);
assert(!/(eyJ[A-Za-z0-9_-]{20,}|sk_[a-z]+_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,})/.test(t),'documento não pode conter segredo');
assert(fs.existsSync('tools/hml-rules-lab/rules-test.cjs'),'laboratório de regras ausente');
console.log('ok isolamento doc');

assert(require('fs').existsSync('docs/DFL-HML-MUSE-ROTEIRO-20261221.md'),'roteiro do Muse ausente');
