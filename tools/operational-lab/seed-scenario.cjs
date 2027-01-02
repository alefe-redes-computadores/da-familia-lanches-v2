// Grava um cenário de operação no Firestore EMULADO (settings/loja). Recusa rodar fora do emulador.
// Uso: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/operational-lab/seed-scenario.cjs <cenario>
const {buildScenario,names}=require('./scenarios.cjs');
const host=process.env.FIRESTORE_EMULATOR_HOST||'';
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(host)){console.error('RECUSADO: este laboratório só grava em emulador local (FIRESTORE_EMULATOR_HOST=127.0.0.1:PORTA).');process.exit(2);}
const name=process.argv[2];
if(!names.includes(name)){console.error('Cenário inválido. Opções: '+names.join(', '));process.exit(1);}
const {initializeApp}=require(process.cwd()+'/node_modules/firebase-admin/lib/app');
const {getFirestore}=require(process.cwd()+'/node_modules/firebase-admin/lib/firestore');
const app=initializeApp({projectId:process.env.GOOGLE_CLOUD_PROJECT||'da-familia-lanches'});
getFirestore(app).doc('settings/loja').set(buildScenario(name,new Date())).then(()=>{console.log('cenário gravado no emulador:',name);process.exit(0)}).catch(e=>{console.error(e.message);process.exit(1)});
