const fs=require('fs');
const page=fs.readFileSync('src/app/acompanhar/page.tsx','utf8');
const layout=fs.readFileSync('src/app/layout.tsx','utf8');
if(/template:\s*"%s \| Da Família Lanches"/.test(layout)&&/title:'[^']*\| Da Família Lanches'/.test(page)) throw new Error('titulo do acompanhar repete a marca (o layout ja acrescenta)');
// Nenhuma pagina pode repetir a marca que o template ja coloca.
const {execSync}=require('child_process');
const dup=execSync("grep -rlE \"title:\\s*['\\\"][^'\\\"]*\\| Da Família Lanches['\\\"]\" src/app || true").toString().trim();
if(dup) throw new Error('titulo com marca duplicada em: '+dup);
const css=fs.readFileSync('src/components/tracking/TrackingExperience.module.css','utf8');
if(!/\.footer a\{[^}]*min-height:44px/.test(css)) throw new Error('"Voltar ao cardapio" precisa de area de toque de 44px');
console.log('Acompanhar: titulo sem marca duplicada e toque confortavel OK');
