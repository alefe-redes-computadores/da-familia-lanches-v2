import { normalizarStatus } from "@/lib/orderUtils";
import { redeliveryView, resumedRedeliveryCharge, resumedRedeliveryPaid, type RedeliveryState } from "@/lib/redelivery";

type OrderLike = Record<string, unknown>;
export type DeliveryTrackingPresentation = {
  visible: boolean; terminal: boolean; tone: "route"|"next"|"done"|"issue";
  eyebrow: string; title: string; description: string; detail: string | null;
  stopsAhead: number | null; totalStops: number | null; isNext: boolean;
};
const n=(v:unknown)=>Number.isInteger(v)&&Number(v)>=0?Number(v):null;
const s=(v:unknown)=>typeof v==="string"?v.trim():"";
/** Só o que está registrado como pago conta: comprovante enviado ou chave copiada não bastam. */
export function isOrderPaid(order:OrderLike){
  const status=s(order.paymentStatus||order.statusPagamento).toLowerCase();
  return order.isPaid===true||order.pago===true||order.pixConfirmed===true||["paid","pago","approved","aprovado","confirmed","confirmado"].includes(status);
}
export function paymentGuidance(order:OrderLike){
  const raw=s(order.metodoPagamento).toLowerCase();
  const paid=isOrderPaid(order);
  if(paid||raw.includes("pix")) return null;
  if(raw.includes("dinheiro")){
    const troco=Number(String(order.trocoPara??"").replace(",","."));
    return Number.isFinite(troco)&&troco>0?`Pagamento em dinheiro · troco para ${troco.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}.`:`Pagamento em dinheiro · se possível, deixe o valor preparado.`;
  }
  if(raw.includes("debito")||raw.includes("débito")) return "Pagamento no débito · deixe o cartão preparado.";
  if(raw.includes("credito")||raw.includes("crédito")||raw.includes("cartao")||raw.includes("cartão")) return "Pagamento no cartão · deixe o cartão preparado.";
  return null; // Unknown internal payment strings are not public guidance.
}
/** Pagamento e, quando o Site sabe, a taxa da nova tentativa: quem vai receber precisa saber o que separar. */
function resumedDetail(order:OrderLike){
  const fee=typeof order.resumedFeeCents==="number"?order.resumedFeeCents:resumedRedeliveryCharge(order);
  const settled=order.resumedFeePaid===true||resumedRedeliveryPaid(order);
  const note=fee===null?"":settled&&fee>0?"Taxa da nova tentativa já paga.":fee>0?`Taxa da nova tentativa: ${(fee/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}, a pagar na entrega.`:"Nova tentativa sem cobrança adicional.";
  return [paymentGuidance(order),note].filter(Boolean).join(" ")||null;
}
/** Depois que o cliente pede a nova tentativa, o aviso da falha diz em que pé está: não manda pedir de novo. */
const AFTER_REQUEST:Partial<Record<RedeliveryState,[tone:"issue"|"done",title:string,description:string]>>={
  waiting:["issue","Aguardando a loja","A loja confirma se a nova tentativa é possível."],
  fee_pending:["issue","A loja espera sua resposta","A nova tentativa só sai se você aceitar a taxa."],
  confirmed:["done","Nova tentativa confirmada","Quando a entrega sair de novo, aparece aqui."],
  fee_accepted:["done","Nova tentativa confirmada","Quando a entrega sair de novo, aparece aqui."],
  fee_paid:["done","Nova tentativa confirmada","Quando a entrega sair de novo, aparece aqui."],
  declined:["issue","Fale com a loja","A nova tentativa não foi confirmada."],
  refused:["issue","Fale com a loja","A nova tentativa não foi registrada pelo Site."],
};
/** A etapa comercial permanece em saída durante o retorno; a ocorrência é a autoridade até novo despacho. */
export function deliveryTrackingBlocksProgress(order:OrderLike, tracking:DeliveryTrackingPresentation):boolean{
  return tracking.visible&&!tracking.terminal&&(tracking.tone==="issue"||order.deliveryTrackingEvent==="delivery.failed");
}
export function deliveryTrackingPresentation(order:OrderLike):DeliveryTrackingPresentation{
  const status=normalizarStatus(typeof order.status === 'string' ? order.status : undefined);
  const pickup=order.tipoEntrega==="pickup";
  const event=s(order.deliveryTrackingEvent);
  const stopsAhead=n(order.deliveryStopsAhead); const totalStops=n(order.deliveryTotalStops);
  const operationalCompleted=order.deliveryOperationalCompleted===true||Boolean(s(order.deliveryOperationalCompletedAt))||event==="delivery.completed";
  // R36: assigned != departed. Never display the customer as next from a
  // missing/contradictory stop position; only a started-route event can prove it.
  const departed=event==="delivery.out_for_delivery"||event==="delivery.position_changed"||event==="delivery.next_stop";
  const nextContradiction=order.deliveryIsNextStop===true&&stopsAhead!==null&&stopsAhead!==0;
  const positionVerified=departed&&!nextContradiction&&totalStops!==null&&totalStops>0&&stopsAhead!==null&&stopsAhead<totalStops;
  // Preserve legacy explicit next-stop with zero/absent count, but reject contradictory actual evidence.
  const eventProvesNext=event==="delivery.next_stop"&&!nextContradiction&&(totalStops===null||totalStops>0)&&(stopsAhead===null||stopsAhead===0);
  const isNext=!operationalCompleted&&status!=="Finalizado"&&(eventProvesNext||(positionVerified&&stopsAhead===0));
  const validStopsAhead=positionVerified?stopsAhead:null;
  if(pickup||status==="Cancelado"||(status==="Finalizado"&&!operationalCompleted)||(!event&&!operationalCompleted)) return {visible:false,terminal:false,tone:"route",eyebrow:"",title:"",description:"",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  // A loja registrou a saída sem rota no Entregas: a tela não pode dizer "aguardando rota" ao lado de "saiu".
  if(!operationalCompleted&&status==="Saiu para Entrega"&&order.statusOrigin==="site_admin"&&!departed&&event!=="delivery.failed")return {visible:true,terminal:false,tone:"route",eyebrow:"SAIU PARA ENTREGA",title:"Seu pedido saiu",description:"A loja registrou a saída. A posição na rota ainda não está disponível.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  if(!operationalCompleted&&order.deliveryTrackingPositionState==="unassigned"&&event!=="delivery.failed")return {visible:true,terminal:false,tone:"route",eyebrow:"ENTREGA EM ORGANIZAÇÃO",title:"Aguardando rota",description:"A equipe está organizando a entrega. Ainda não há posição de rota confirmada.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  if(operationalCompleted) return {visible:true,terminal:true,tone:"done",eyebrow:"ENTREGA CONCLUÍDA",title:"Pedido entregue ✓",description:"A operação marcou esta entrega como concluída.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  const asked=event==="delivery.failed"?AFTER_REQUEST[redeliveryView(order)?.state??"offer"]:undefined;
  if(asked) return {visible:true,terminal:false,tone:asked[0],eyebrow:"NOVA TENTATIVA",title:asked[1],description:asked[2],detail:null,stopsAhead:null,totalStops:null,isNext:false};
  if(event==="delivery.failed") return {visible:true,terminal:false,tone:"issue",eyebrow:"ENTREGA NÃO CONCLUÍDA",title:"Precisamos da sua ajuda",description:order.deliveryRedeliveryContract==="redelivery_request_v1"?"Não conseguimos concluir a entrega. Peça uma nova tentativa abaixo; nada muda sem a confirmação da loja.":"Não conseguimos concluir a entrega. Fale com a loja para combinar uma nova tentativa; nada muda sem a confirmação dela.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  if(event==="route.completed")return {visible:true,terminal:false,tone:"issue",eyebrow:"ROTA ENCERRADA",title:"Situação da entrega a confirmar",description:"A rota foi encerrada, mas a conclusão deste pedido ainda não foi confirmada.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
  // Depois de uma ocorrência, só o despacho confirmado pelo Entregas diz que voltou para a rua.
  const resumed=Boolean(s(order.deliveryResumedAttemptId))||order.deliveryResumed===true;
  // A taxa a separar não some quando o cliente vira a próxima parada.
  const arriving=resumed?resumedDetail(order):paymentGuidance(order);
  if(isNext) return {visible:true,terminal:false,tone:"next",eyebrow:"VOCÊ É O PRÓXIMO",title:"Prepare-se para receber seu pedido",description:"Sua parada é a próxima pendente na rota de entrega.",detail:arriving,stopsAhead,totalStops,isNext:true};
  if(resumed&&validStopsAhead===null) return {visible:true,terminal:false,tone:"route",eyebrow:"NOVA TENTATIVA",title:"A caminho de novo",description:"A loja confirmou uma nova tentativa de entrega.",detail:resumedDetail(order),stopsAhead:null,totalStops:null,isNext:false};
  if(validStopsAhead!==null) return {visible:true,terminal:false,tone:"route",eyebrow:"PEDIDO NA ROTA",title:validStopsAhead===1?"1 parada antes da sua":`${validStopsAhead} paradas antes da sua`,description:"A posição considera paradas físicas pendentes, não a quantidade de pedidos.",detail:arriving,stopsAhead:validStopsAhead,totalStops,isNext:false};
  return {visible:true,terminal:false,tone:"route",eyebrow:"PEDIDO NA ROTA",title:"Sua entrega já está na operação",description:"A equipe de entregas já recebeu seu pedido e o acompanhamento atualiza automaticamente.",detail:null,stopsAhead:null,totalStops:null,isNext:false};
}
