const s=require('fs').readFileSync('src/components/layout/header.module.css','utf8');
// ER08: o selo nunca encolhe; na rolagem do celular o topo vira menu, busca ampla, Bão e sacola, com a mesma altura.
if(!s.includes('.mark{flex:0 0 auto')) throw new Error('o selo pode voltar a ser espremido');
for(const r of ['.header[data-compact-search="true"] .menuTrail{order:-1}','.header[data-compact-search="true"] .desktopCart{display:grid}','.header[data-compact-search="true"] .compactSearch{display:flex']) if(!s.includes(r)) throw new Error('composição compacta perdeu: '+r);
if(/\.header\[data-compact[^\]]*\]\{[^}]*height:/.test(s)) throw new Error('o topo voltou a mudar de altura na rolagem');
console.log('Topo compacto: composição própria, altura estável OK');
