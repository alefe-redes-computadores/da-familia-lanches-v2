// S19-R01/R02: nada no caminho do cliente troca a tela do pedido por um canal externo; avisar o Pix fica na tela.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
const walk=d=>fs.readdirSync(path.join(root,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(`${d}/${e.name}`):/\.tsx?$/.test(e.name)?[`${d}/${e.name}`]:[]);
const EXTERNAL=/(window\.)?location\.(assign|replace)\(\s*(data\.)?(whatsappUrl|proofUrl|businessWhatsAppUrl)|location\.href\s*=\s*(whatsappUrl|proofUrl|businessWhatsAppUrl)/;
const bad=walk('src/components').filter(f=>EXTERNAL.test(fs.readFileSync(path.join(root,f),'utf8')));
assert.deepEqual(bad,[],`tela do pedido substituída por canal externo: ${bad}`);
console.log('ok site-pix-continuidade');
