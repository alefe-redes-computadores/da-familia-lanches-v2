const s=require('fs').readFileSync('src/components/layout/header.module.css','utf8');
const tail=s.slice(s.lastIndexOf('Selo do topo compacto'));
if(!/@media\(max-width:760px\)\{\.header\[data-compact=true\] \.brandBlock\{flex:0 0 auto;max-width:none;min-width:42px\}\.header\[data-compact=true\] \.status\{max-width:none\}\}/.test(tail)) throw new Error('selo do topo compacto voltou a ser espremido em 42px (bolinha cortada na borda em telas de 360px)');
console.log('Topo compacto: selo inteiro sob o DFL OK');
