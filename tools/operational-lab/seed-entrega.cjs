// Grava taxas de entrega FICTÍCIAS por bairro no Firestore EMULADO. Recusa rodar fora do emulador local.
// Uso: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/operational-lab/seed-entrega.cjs
const host=process.env.FIRESTORE_EMULATOR_HOST||'';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)){console.error('RECUSADO: este laboratório só grava em emulador local.');process.exit(2)}
const TABELA=[{nome:'Centro',taxa:5},{nome:'Jardim Quebec',taxa:8},{nome:'Bairro Exemplo',taxa:12}];
if(require.main!==module){module.exports={TABELA};return}
const {initializeApp}=require(process.cwd()+'/node_modules/firebase-admin/lib/app');
const {getFirestore}=require(process.cwd()+'/node_modules/firebase-admin/lib/firestore');
const db=getFirestore(initializeApp({projectId:process.env.GOOGLE_CLOUD_PROJECT||'da-familia-lanches'}));
(async()=>{await db.doc('TaxasDeEntrega/bairros/lista/tabela').set({data:TABELA});await db.doc('settings/delivery').set({defaultFee:6});
console.log('taxas fictícias gravadas no emulador:',TABELA.map(t=>t.nome+' R$ '+t.taxa).join(', '));process.exit(0)})().catch(e=>{console.error('FALHA',e.message);process.exit(1)});
