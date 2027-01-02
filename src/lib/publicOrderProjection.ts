/** Presentation only: no Firestore, transport, token, note or commercial mutation. */
const titles:Record<string,string>={
 received:"Pedido recebido",scheduled:"Pedido agendado",scheduled_late:"Agendamento atrasado",scheduled_accepted:"Agendamento aceito",confirmed:"Pedido aceito",preparing:"Em preparo",ready:"Pedido pronto",assigned:"Organizado para entrega",out_for_delivery:"Saiu para entrega",next_stop:"Você é a próxima parada",delivered:"Pedido entregue",delivery_issue:"A entrega precisa de atenção",cancelled:"Pedido cancelado"
};
const descriptions:Record<string,string>={
 received:"Recebemos seu pedido e ele aguarda confirmação da equipe.",scheduled:"A loja recebeu o pedido para o próximo período de atendimento.",scheduled_late:"O horário agendado já passou e o preparo ainda não começou. Fale com a loja para confirmar ou combinar um novo horário.",scheduled_accepted:"A loja aceitou seu agendamento. O preparo ainda não começou.",confirmed:"A loja aceitou seu pedido. O preparo ainda não começou.",preparing:"A cozinha já está preparando seu pedido.",ready:"Seu pedido está pronto e aguarda despacho.",assigned:"Seu pedido está organizado para uma rota. Isso ainda não significa que saiu da loja.",out_for_delivery:"O pedido está a caminho do endereço informado.",next_stop:"Sua parada é a próxima pendente na rota de entrega.",delivered:"Entrega concluída. Obrigado por pedir com a gente.",delivery_issue:"A equipe registrou uma ocorrência na entrega.",cancelled:"Este pedido foi cancelado."
};
/** Horário combinado que passou sem o preparo começar: o cliente é avisado, o pedido não muda. */
export const isLateSchedule=(scheduledFor:unknown,now=Date.now())=>typeof scheduledFor==="string"&&Date.parse(scheduledFor)<now;
export function sitePublicStage(status:string,accepted=false,scheduledFor?:unknown){
 switch(status){
  case "Agendado":return isLateSchedule(scheduledFor)?"scheduled_late":accepted?"scheduled_accepted":"scheduled";
  case "Pendente":return accepted?"confirmed":"received";
  case "Em Produção":return"preparing";
  case "Pronto":return"ready";
  case "Saiu para Entrega":return"out_for_delivery";
  case "Finalizado":return"delivered";
  case "Cancelado":return"cancelled";
  default:return"unknown";
 }
}
export function publicOrderPresentation(stage:string,fulfillment:"delivery"|"pickup",routeFresh=true){
 const pickup=fulfillment==="pickup";
 if(["assigned","out_for_delivery","next_stop","delivery_issue"].includes(stage)&&pickup)return{title:"Aguardando atualização do pedido",description:"Confira as próximas etapas confirmadas.",routeVisible:false};
 if(["assigned","out_for_delivery","next_stop"].includes(stage)&&!routeFresh)return{title:"Última informação da rota",description:"A rota ainda precisa de uma nova atualização. A posição pode ter mudado.",routeVisible:false};
 if(pickup&&stage==="ready")return{title:"Pronto para retirada",description:"Seu pedido está pronto no balcão.",routeVisible:false};
 if(pickup&&stage==="delivered")return{title:"Pedido retirado",description:"Retirada concluída. Obrigado por pedir com a gente.",routeVisible:false};
 return{title:titles[stage]??"Acompanhamento do pedido",description:descriptions[stage]??"Acompanhe as próximas etapas confirmadas.",routeVisible:!pickup&&routeFresh&&["assigned","out_for_delivery","next_stop"].includes(stage)};
}
export function isPublicRouteFresh(eventMillis:number|null|undefined,stale:boolean,now=Date.now()){
 return !stale&&typeof eventMillis==="number"&&Number.isFinite(eventMillis)&&eventMillis>0&&eventMillis<=now&&now-eventMillis<=300000;
}
