// Cenários de operação da loja para laboratórios ISOLADOS (emulador). Fonte única: o documento settings/loja,
// avaliado pela MESMA regra do Site e do servidor (src/lib/storeSchedule.ts). Nada aqui cria regra comercial nova.
// Determinístico: cada cenário é montado em relação ao instante informado, então o resultado esperado não depende do dia nem da hora da execução.
const DAYS=['sun','mon','tue','wed','thu','fri','sat'];
const TZ='America/Sao_Paulo';
function local(now,tz=TZ,offsetDays=0){
  const d=new Date(now.getTime()+offsetDays*86400000);
  const f=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'});
  const p=Object.fromEntries(f.formatToParts(d).map(x=>[x.type,x.value]));
  const map={Sun:'sun',Mon:'mon',Tue:'tue',Wed:'wed',Thu:'thu',Fri:'fri',Sat:'sat'};
  return {date:`${p.year}-${p.month}-${p.day}`,day:map[p.weekday]};
}
const week=(enabledDays,open='18:00',close='23:00')=>Object.fromEntries(DAYS.map(k=>[k,{enabled:enabledDays.includes(k),open,close}]));
// Janela 00:00→00:00 = dia inteiro (regra de virada de meia-noite do próprio Site): aberta em qualquer minuto do dia.
const ALL_DAY=['00:00','00:00'];
const SCENARIOS={
  'aberta-regular':{descricao:'Horário regular, aberta agora (hoje com expediente o dia todo).',expected:{isOpen:true,mode:'auto'},build:(now)=>({mode:'auto',timezone:TZ,schedule:week([local(now).day],...ALL_DAY),exceptions:[]})},
  'fechada-regular':{descricao:'Horário regular, fechada agora (próximo expediente em 2 dias).',expected:{isOpen:false,mode:'auto',hasNextOpen:true},build:(now)=>({mode:'auto',timezone:TZ,schedule:week([local(now,TZ,2).day]),exceptions:[]})},
  'excecao-fechada':{descricao:'Hoje é feriado/exceção fechada, apesar do horário regular.',expected:{isOpen:false,mode:'auto',source:'exception'},build:(now)=>({mode:'auto',timezone:TZ,schedule:week(DAYS,...ALL_DAY),exceptions:[{date:local(now).date,closed:true,label:'Fechado hoje (feriado fictício)'}]})},
  'excecao-aberta':{descricao:'Hoje abre excepcionalmente, apesar de o dia regular estar fechado.',expected:{isOpen:true,mode:'auto',source:'exception'},build:(now)=>({mode:'auto',timezone:TZ,schedule:week([]),exceptions:[{date:local(now).date,closed:false,open:ALL_DAY[0],close:ALL_DAY[1],label:'Abertura especial fictícia'}]})},
  'aberta-manual':{descricao:'Aberta por decisão manual.',expected:{isOpen:true,mode:'force_open',source:'manual'},build:()=>({mode:'force_open',timezone:TZ,schedule:week([]),exceptions:[]})},
  'fechada-manual':{descricao:'Fechada por decisão manual (pausa).',expected:{isOpen:false,mode:'force_closed',source:'manual'},build:()=>({mode:'force_closed',timezone:TZ,schedule:week(DAYS,...ALL_DAY),exceptions:[]})},
  'manutencao':{descricao:'Manutenção: pedidos indisponíveis para o público.',expected:{isOpen:false,mode:'test_open',source:'manual'},build:()=>({mode:'test_open',timezone:TZ,schedule:week(DAYS,...ALL_DAY),exceptions:[],testAllowedEmails:[]})},
  'somente-retirada':{descricao:'Site somente retirada (entregas nas plataformas), aberta.',expected:{isOpen:true,mode:'platforms_pickup_only'},build:(now)=>({mode:'platforms_pickup_only',timezone:TZ,schedule:week([local(now).day],...ALL_DAY),exceptions:[]})},
};
function buildScenario(name,now=new Date()){const s=SCENARIOS[name];if(!s)throw new Error('Cenário desconhecido: '+name);return s.build(now);}
module.exports={SCENARIOS,buildScenario,names:Object.keys(SCENARIOS)};
