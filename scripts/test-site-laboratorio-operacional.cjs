// Laboratório operacional: cenários da loja são determinísticos e passam pela MESMA regra do Site/servidor; o gravador só toca em emulador.
const assert=require('assert'),fs=require('fs'),ts=require('typescript'),Module=require('module'),path=require('path'),cp=require('child_process');
function load(file){const src=fs.readFileSync(file,'utf8');const out=ts.transpileModule(src,{compilerOptions:{module:'commonjs',target:'es2020',esModuleInterop:true}}).outputText;const m=new Module(file);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=r=>r.startsWith('@/')?load(path.resolve('src',r.slice(2))+'.ts'):require(r);m._compile(out,file);return m.exports}
const {evaluateStoreStatus,normalizeStoreSettings}=load(path.resolve('src/lib/storeSchedule.ts'));
const {SCENARIOS,buildScenario,names}=require('../tools/operational-lab/scenarios.cjs');
// Instantes variados (dia útil de madrugada, sexta à noite, domingo quase meia-noite, feriado, virada de dia), em horário de Brasília (UTC-3).
const instants=['2026-12-22T06:00:00Z','2026-12-25T23:30:00Z','2026-12-28T02:59:00Z','2026-12-31T03:00:00Z','2027-01-01T02:59:30Z','2027-03-03T15:00:00Z'];
for(const iso of instants){const now=new Date(iso);
  for(const name of names){const sc=SCENARIOS[name],s=normalizeStoreSettings(buildScenario(name,now)),r=evaluateStoreStatus(s,now);
    const at=`${name} @ ${iso}`;
    assert.equal(r.isOpen,sc.expected.isOpen,'isOpen '+at+' '+JSON.stringify(r));
    assert.equal(r.mode,sc.expected.mode,'mode '+at);
    if(sc.expected.source)assert.equal(r.source,sc.expected.source,'source '+at);
    if(sc.expected.hasNextOpen)assert(r.nextOpenLabel,'próxima abertura '+at);}}
// Meia-noite exata e um minuto depois: a loja "aberta-regular" não pode piscar fechada na virada.
for(const iso of ['2026-12-23T02:59:59Z','2026-12-23T03:00:00Z','2026-12-23T03:00:01Z']){const now=new Date(iso);assert.equal(evaluateStoreStatus(normalizeStoreSettings(buildScenario('aberta-regular',now)),now).isOpen,true,'virada '+iso);}
// O gravador só toca em emulador local e nunca em credencial de produção.
const seed=path.resolve('tools/operational-lab/seed-scenario.cjs');
const refused=cp.spawnSync('node',[seed,'aberta-regular'],{env:{PATH:process.env.PATH},encoding:'utf8'});
assert.equal(refused.status,2,'sem emulador: recusa');assert(/só grava em emulador/.test(refused.stderr));
const refusedProd=cp.spawnSync('node',[seed,'aberta-regular'],{env:{PATH:process.env.PATH,FIRESTORE_EMULATOR_HOST:'firestore.googleapis.com:443'},encoding:'utf8'});
assert.equal(refusedProd.status,2,'destino não-local: recusa');
const seedSrc=fs.readFileSync(seed,'utf8');assert(!/applicationDefault|cert\(|serviceAccount|private_key/i.test(seedSrc),'sem credencial real');
// O servidor continua sendo a autoridade: valida o horário na mesma transação do pedido com a mesma regra.
const orders=fs.readFileSync('src/app/api/orders/route.ts','utf8');
assert(/adminDb\.doc\("settings\/loja"\)/.test(orders)&&/evaluateStoreStatus\(authoritativeStore\)\.isOpen/.test(orders),'validação de horário no servidor intacta');
assert(!/tools\/operational-lab|operational-lab/.test(orders+fs.readFileSync('src/lib/shopStatus.ts','utf8')),'nenhum atalho do laboratório dentro do código de produção');
console.log('OK Laboratório operacional: cenários determinísticos, mesma regra do servidor e gravação só em emulador');
