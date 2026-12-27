import type { ShopStatus } from "../shopStatus";
import { weeklyHoursSentence } from "../channelReplies";
import { DAYS, type StoreSettings } from "../storeSchedule";
import type { DFLHelpAnswer } from "../dflAssistGuidance";

/** Use the existing public store authority, not conversational guesses or calendar defaults. */
const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9/]+/g," ").trim();
const answer=(title:string,guidance:string,caution?:string):DFLHelpAnswer=>({
 topic:"human",title,guidance,action:"human",actionLabel:"Consultar a equipe",...(caution?{caution}:{})
});
const unknown=(title="Horário ainda não confirmado")=>answer(title,"Não encontrei uma decisão publicada e confirmada para esse atendimento. Consulte a equipe antes de se organizar.");
const hours=(v:unknown):v is string=>typeof v==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
function dateParts(now:number,zone:string){
 try { const parts=new Intl.DateTimeFormat("en-CA",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(now));
  const get=(type:string)=>parts.find(p=>p.type===type)?.value||"";
  return {year:Number(get("year")),date:[get("year"),get("month"),get("day")].join("-")};
 }catch{return null;}
}
export function resolveBusinessHelp(query:string,status:ShopStatus,now=Date.now()):DFLHelpAnswer|null {
 const q=normalized(query);
 if(/\b(?:historia (?:da|do) (?:loja|empresa|lanchonete|da familia)|quando (?:a loja|a empresa|a lanchonete) (?:fundou|foi fundada|comecou)|quem fundou)\b/.test(q))
  return answer("Sobre a Da Família Lanches","Não tenho uma história institucional publicada e confirmada para responder com segurança. A equipe pode esclarecer.");
 const operation=/\b(?:abre|abrem|abrir|abertos?|abertas?|fecha|fecham|fechar|fechados?|fechadas?|funciona|funcionar|funcionamento|expediente|horario|horarios|atendimento)\b/.test(q);
 if(!operation)return null;
 // Explicit holidays require a public date exception; don't reuse weekly defaults.
 const special=/\b(?:natal|vespera de natal|ano novo|reveillon|virada|feriado)\b/.test(q);
 const future=/\b(?:amanha|semana que vem|proximo|proxima|domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/.test(q)||/\b\d{1,2}\/\d{1,2}\b/.test(q);
 const current=/\b(?:agora|hoje|nesse momento|esta abert[oa]|estao abert[oa]s|esta fechad[oa]|estao fechad[oa]s|que horas|horario de funcionamento|horario da loja|qual o horario)\b/.test(q);
 // "Qual o horário?", "que dias abrem?": pergunta geral sobre a agenda publicada.
 const general=/\b(?:horarios?|que horas|que dias|funcionamento|expediente|abre|abrem|fecha|fecham)\b/.test(q);
 if(!special&&!future&&!current&&!general)return null;
 if(status.confirmed!==true||!status.publicFactsConfirmed||!status.publicSchedule||!Number.isFinite(now)){
  // O topo do Site mostra o estado efetivo lido agora; o Bão diz o mesmo, sem afirmar horário que ninguém publicou.
  // Com a próxima abertura já exibida no topo, o Bão diz a mesma coisa em vez de "não confirmado".
  if((current||general)&&!special&&!future&&status.confirmed===true&&status.mode!=="test_open"&&!status.isOpen&&status.nextOpenLabel)return answer("Fechado agora",`O Site não está aceitando pedidos agora. Abre ${status.nextOpenLabel}. O horário de fechamento não está publicado aqui.`);
  if(current&&!special&&!future&&status.confirmed===true&&status.mode!=="test_open")return answer("Horário não confirmado",status.isOpen?"O Site está aceitando pedidos agora, mas o horário de fechamento não está publicado.":"O Site não está aceitando pedidos agora. Confirme o horário com a equipe.");
  return unknown();
 }
 if(special||future){
  const civil=dateParts(now,status.publicSchedule.timezone||"America/Sao_Paulo");
  if(!civil)return unknown();
  let dayMonth:string|undefined;
  if(/\bvespera de natal\b/.test(q))dayMonth="12-24";
  else if(/\bnatal\b/.test(q))dayMonth="12-25";
  else if(/\b(?:reveillon|virada)\b/.test(q))dayMonth="12-31";
  else if(/\bano novo\b/.test(q))dayMonth="01-01";
  else { const m=q.match(/\b(\d{1,2})\/(\d{1,2})\b/);if(m)dayMonth=m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"); }
  // Dia da semana ou "amanhã": vale a agenda habitual publicada, com a exceção da data quando houver.
  if(!dayMonth){
   const names=["domingo","segunda","terca","quarta","quinta","sexta","sabado"];
   const today=new Date(`${civil.date}T12:00:00Z`);
   const named=names.findIndex(name=>new RegExp(`\\b${name}\\b`).test(q));
   const offset=/\bamanha\b/.test(q)?1:named>=0?(named-today.getUTCDay()+7)%7:null;
   if(offset===null||special)return unknown();
   const date=new Date(today.getTime()+offset*86400000),iso=date.toISOString().slice(0,10),index=date.getUTCDay();
   const ex=status.publicSchedule.exceptions.find(e=>e.date===iso),day=status.publicSchedule.schedule[DAYS[index].key];
   const when=/\bamanha\b/.test(q)?"Amanhã":`${DAYS[index].label} (${iso.slice(8,10)}/${iso.slice(5,7)})`;
   const open=ex?.open??day.open,close=ex?.close??day.close,enabled=!ex?.closed&&(ex?.open&&ex?.close?true:day.enabled);
   if(!enabled)return answer("Não abrimos nesse dia",`${when}: a agenda publicada está fechada.`);
   return answer("Horário publicado",`${when}: das ${open} às ${close}.`,"O atendimento pode mudar; no dia, o cardápio mostra se a loja está aberta.");
  }
  const year=q.match(/\b(20\d{2})\b/);
  let target=(year?Number(year[1]):civil.year)+"-"+dayMonth;
  if(!year&&target<civil.date)target=(civil.year+1)+"-"+dayMonth;
  const rows=status.publicSchedule.exceptions.filter(e=>e.date===target);
  if(rows.length!==1)return unknown();
  const ex=rows[0],label=target.slice(8,10)+"/"+target.slice(5,7)+"/"+target.slice(0,4);
  if(ex.closed)return answer("Expediente especial confirmado",`O calendário publicado informa fechamento em ${label}.`);
  if(hours(ex.open)&&hours(ex.close)&&ex.open!==ex.close)return answer("Expediente especial publicado",`Para ${label}, o calendário informa abertura às ${ex.open} e encerramento às ${ex.close}${ex.close<ex.open?" do dia seguinte":""}.`,"O atendimento efetivo pode sofrer mudanças; confira antes de pedir.");
  return unknown();
 }
 const week=weeklyHoursSentence(status.publicSchedule as StoreSettings);
 const usual=week?` Horário habitual: ${week}`:"";
 if(status.mode==="test_open"||status.mode==="force_closed")return answer("Atendimento indisponível","O atendimento pelo Site está fechado no momento."+usual);
 if(status.isOpen){
  if(status.mode==="platforms_pickup_only")return answer("Site com retirada disponível","O estado confirmado permite retirada pelo Site, sem entrega própria.");
  return answer("Estamos abertos agora",(status.nextCloseLabel?`Fechamos ${status.nextCloseLabel}.`:"Confira as modalidades disponíveis na sacola.")+usual);
 }
 return answer("Estamos fechados agora",(status.nextOpenLabel?`Abrimos ${status.nextOpenLabel}. Já dá para agendar ao finalizar.`:"A próxima abertura ainda não está definida.")+usual);
}
