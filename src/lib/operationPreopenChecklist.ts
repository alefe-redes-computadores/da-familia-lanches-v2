/** R39: triagem somente de leitura. Não afirma que a loja está pronta só por ausência de alertas. */
export type ReadinessLevel = "ok" | "review" | "unknown";
export type ReadinessCheck = {id:string;title:string;level:ReadinessLevel;detail:string};
export type PreopenInput = {
  activeOrders:number;attentionOrders:number;outboxBacklog:number|null;
  quarantined:number|null;remoteError:boolean;remoteState:"healthy"|"attention"|"quarantine"|null;
};
export function inspectPreopenChecklist(v:PreopenInput):ReadinessCheck[] {
  return [
    {id:"queue",title:"Fila para a abertura",level:v.activeOrders>0?"review":"ok",detail:v.activeOrders>0?
      `${v.activeOrders} pedido(s) em aberto. Confira antes de começar o turno.`:"Nenhum pedido em aberto entre os carregados."},
    {id:"attention",title:"Alertas de pedidos",level:v.attentionOrders>0?"review":"ok",detail:v.attentionOrders>0?
      `${v.attentionOrders} pedido(s) precisam de atenção.`:"Nenhum alerta entre os pedidos carregados."},
    {id:"integration",title:"Ligação com o Entregas",level:v.remoteError||v.remoteState===null?"unknown":v.remoteState==="healthy"?"ok":"review",detail:v.remoteError?
      "A última consulta falhou. Confira novamente a integração.":v.remoteState===null?
      "Use Verificar para consultar a integração; sem verificar, não dá para saber se está funcionando.":v.remoteState==="healthy"?
      "Sem alertas na última verificação.":"Há algo para conferir na ligação antes de abrir."},
    {id:"outbox",title:"Envios ao Entregas",level:v.outboxBacklog===null||v.quarantined===null||v.remoteError?"unknown":v.outboxBacklog+v.quarantined>0?"review":"ok",detail:
      v.outboxBacklog===null||v.quarantined===null||v.remoteError?"Ainda não verificado.":
      v.outboxBacklog+v.quarantined>0?`${v.outboxBacklog} aguardando envio, ${v.quarantined} retido(s) para conferência.`:"Sem pendências na última verificação."},
  ];
}
