const fs=require('fs'),path=require('path'),ts=require('typescript'),assert=require('assert');
const root=path.join(__dirname,'..'),cache={};
function load(name){const file=path.join(root,'src',name+'.ts');if(cache[file])return cache[file].exports;const m={exports:{}};cache[file]=m;
  const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('module','exports','require',js)(m,m.exports,(id)=>id.startsWith('@/')?load(id.slice(2)):id.startsWith('.')?load(path.relative(path.join(root,'src'),path.resolve(path.dirname(file),id))):require(id));return m.exports;}
const {stageGate,RETURN_OPEN}=load('lib/preparationGaps'),{entregasOutcome,entregasSyncLine}=load('lib/entregasOutcome'),
  {deliveryTrackingPresentation:tracking}=load('lib/deliveryTracking'),{isHmlOrderRuntime}=load('lib/hmlSeed/policy');
const order={status:'Saiu para Entrega',tipoEntrega:'delivery',itens:[{name:'X',quantity:1,price:10}],address:'Rua das Flores, 10, Centro',metodoPagamento:'dinheiro'};
// C01: retorno aberto exige a afirmação de nova tentativa, mesmo depois de conferências antigas.
const open=stageGate({...order,deliveryTrackingEvent:'delivery.failed',stageConfirmedGaps:[RETURN_OPEN]},'Finalizado');
assert(open.pending.includes(RETURN_OPEN),'retorno aberto pede confirmação');
assert(!stageGate(order,'Finalizado').pending.includes(RETURN_OPEN),'sem retorno não pergunta nada');
// C02: saída registrada pela loja não aparece como "aguardando rota".
const left=tracking({...order,statusOrigin:'site_admin',deliveryTrackingEvent:'delivery.assigned',deliveryTrackingPositionState:'unassigned'});
assert.strictEqual(left.title,'Seu pedido saiu');assert.strictEqual(left.stopsAhead,null);
// C03: receber não é aplicar; recusa aparece.
assert.strictEqual(entregasOutcome({ok:true,accepted:true}).outcome,'received');
assert.strictEqual(entregasSyncLine({status:'Finalizado',entregasSync:{status:'Finalizado',outcome:'received'}}),'');
assert(entregasSyncLine({status:'Finalizado',entregasSync:{status:'Finalizado',outcome:'refused',reason:'return_open'}}).includes('não aplicou'));
assert.strictEqual(entregasSyncLine({status:'Finalizado',entregasSync:{status:'Pronto',outcome:'refused'}}),'','resposta de etapa antiga não aparece');
// C05: marca só na homologação.
assert(isHmlOrderRuntime({NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'dfl-finance'}));
assert(!isHmlOrderRuntime({NEXT_PUBLIC_FIREBASE_PROJECT_ID:'da-familia-lanches'}));
assert(!isHmlOrderRuntime({NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION:'1',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'da-familia-lanches'}));
console.log('convergencia bilateral PASS');
