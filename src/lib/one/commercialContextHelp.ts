import type {Product} from "@/data/products";
import type {CartItem} from "@/store/cart.store";
import type {CommercialSettings} from "@/lib/commercialSettings";
import type {DFLHelpAnswer} from "@/lib/dflAssistGuidance";
import type {ShopStatus} from "@/lib/shopStatus";
import {CHECKOUT_PAYMENT_METHODS,CHECKOUT_PAYMENT_LABELS} from "@/lib/checkoutPaymentMethods";
import {projectDeliveryBenefit,rankBenefitTopUps} from "@/lib/one/deliveryBenefit";
import {selectBenefitTopUpProducts} from "@/lib/smartCart";

const norm=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const cartAnswer=(title:string,guidance:string,caution?:string):DFLHelpAnswer=>({topic:"payment",title,guidance,action:"cart",actionLabel:"Conferir carrinho",...(caution?{caution}:{})});
const catalogAnswer=(title:string,guidance:string,caution?:string):DFLHelpAnswer=>({topic:"catalog",title,guidance,action:"catalog",actionLabel:"Voltar às opções",...(caution?{caution}:{})});
export const isBenefitQuestion=(query:string)=>/\b(?:frete gratis|entrega gratis|frete gratuito|entrega gratuita)\b/.test(norm(query));
export type CommercialAssistContext={
 products:Product[];catalogConfirmed:boolean;cart:CartItem[];confirmedSubtotal:number|null;
 commercial:CommercialSettings|null;mode:"pickup"|"delivery";district:string;shop:ShopStatus;origin:string|null;
};
/** Contextual answers use existing facts and authorities. No inferred coupon,
 * guaranteed delivery eligibility, price overrides, or automatic cart mutation. */
export function resolveCommercialContextHelp(query:string,ctx:CommercialAssistContext):DFLHelpAnswer|null{
 const q=norm(query);
 if(isBenefitQuestion(query)){
  if(ctx.mode==="pickup")return cartAnswer("Retirada no balcão","Seu contexto indica retirada; o benefício de frete não se aplica à retirada.");
  if(!ctx.catalogConfirmed||ctx.confirmedSubtotal===null)return cartAnswer("Confira os valores do carrinho","Não posso calcular o valor que falta sem os produtos e adicionais atuais confirmados.");
  if(!ctx.commercial)return cartAnswer("Regra de frete ainda não confirmada","Não encontrei uma regra comercial publicada que permita calcular esse benefício.");
  const benefit=projectDeliveryBenefit(ctx.commercial,ctx.confirmedSubtotal,{mode:ctx.mode,district:ctx.district,quoteConfirmed:false,estimate:true});
  if(benefit.state==="address_needed")return cartAnswer("Frete depende do bairro","Informe o bairro no checkout; existem regras diferentes por endereço.");
  if(benefit.missing===null)return cartAnswer("Benefício não confirmado","A regra publicada não confirma uma meta de frete grátis para este contexto.");
  if(benefit.missing===0)return cartAnswer("Meta estimada alcançada","Pelo subtotal conferido e pela regra publicada, você já alcançou a meta estimada. Não é necessário comprar outro produto para atingir essa meta.","Confirme o endereço e a taxa no checkout; ainda não há uma cotação final.");
  const candidates=selectBenefitTopUpProducts(ctx.cart,ctx.products);
  const best=rankBenefitTopUps(benefit,candidates.map(p=>({productId:p.id,incrementCents:Math.round(p.price*100),eligible:true,available:true})),2);
  const labels=best.flatMap(x=>{const p=candidates.find(p=>p.id===x.productId);return p?[`${p.name} (${money(x.incrementCents/100)})`]:[];});
  return cartAnswer("Quanto falta para a meta",`Pela regra estimada, faltam ${money(benefit.missing)}.${labels.length?" Opções que completariam esse valor: "+labels.join(" ou ")+".":""}`,"A entrega grátis só é confirmada após validar o endereço e a taxa; valores de novos itens precisam ser conferidos.");
 }
 if(/\b(?:cupom|cupons)\b/.test(q)&&/\b(?:tem|tenho|disponivel|disponiveis|instagram|cheguei|desconto|codigo|cupom)\b/.test(q))
  return cartAnswer("Validação de cupom",`${ctx.origin?"A origem comercial desta visita foi registrada. ":""}Informe o código no checkout para validar vigência e elegibilidade. Não tenho um cupom confirmado para prometer nesta compra.`,"A origem da visita não autoriza desconto por si só.");
 if(/\b(?:formas? de pagamento|aceita(?:m)? (?:pix|cartao|dinheiro)|como posso pagar|como pagar)\b/.test(q)){
  if(ctx.shop.confirmed!==true||!ctx.shop.publicFactsConfirmed)return cartAnswer("Pagamento","Não consegui confirmar o estado atual da loja. Confira as opções exibidas no checkout.");
  return cartAnswer("Formas de pagamento do Site",`O checkout aceita ${CHECKOUT_PAYMENT_METHODS.map(m=>CHECKOUT_PAYMENT_LABELS[m]).join(", ")}.`,"Confirme a modalidade e o pagamento antes de enviar o pedido.");
 }
 if(/\b(?:agendar|agendamento|encomendar)\b/.test(q))
  return cartAnswer("Agendamento de pedido",ctx.shop.confirmed===true&&ctx.shop.publicFactsConfirmed?"O checkout consulta os horários efetivamente disponíveis para entrega ou retirada. Escolha a data desejada e confira as vagas.":"Ainda não consegui confirmar a disponibilidade de agendamento.","A abertura da loja não garante um horário de entrega ou retirada.");
 if(/\b(?:posso|pode|como) retirar\b|\bretirar na loja\b/.test(q)){
  if(ctx.shop.confirmed!==true||!ctx.shop.publicFactsConfirmed)return cartAnswer("Retirada","Ainda não consegui confirmar o atendimento. Consulte a modalidade no checkout.");
  if(ctx.shop.mode==="force_closed"||ctx.shop.mode==="test_open")return cartAnswer("Retirada no momento","O atendimento confirmado pelo Site está indisponível. Confira os próximos horários permitidos.");
  return cartAnswer("Retirada na loja",ctx.shop.isOpen?"Escolha retirada no checkout, sem taxa de entrega. O horário de preparo é confirmado na finalização.":"A loja está fechada no último estado confirmado. Consulte as opções de retirada agendada.");
 }
 if(/\b(?:adicionais diferentes|cada lanche|cada unidade|uma pessoa|uma nao quer|um nao quer)\b/.test(q)&&/\b(?:adicional|adicionais|sem|nao quer|tirar|retirar|diferentes)\b/.test(q))
  return catalogAnswer("Escolhas diferentes por pessoa","Para personalizações diferentes, adicione os lanches separadamente com as escolhas de cada pessoa. A seleção atual de adicionais de um combo se aplica ao combo conforme anunciado.","Não vou garantir retirada individual de um ingrediente dentro de um combo sem uma configuração confirmada; confirme a composição com a equipe.");
 const comparison=/\b(?:diferenca entre|comparar) (.+) e (.+)$/.exec(q);
 if(comparison){
  if(!ctx.catalogConfirmed)return catalogAnswer("Comparação indisponível","Não consegui confirmar o cardápio atualizado.");
  const resolve=(name:string)=>ctx.products.filter(p=>norm(p.name)===name||norm(p.id)===name);
  const a=resolve(comparison[1]),b=resolve(comparison[2]);
  if(a.length!==1||b.length!==1||a[0].id===b[0].id)return catalogAnswer("Quais produtos você quer comparar?","Informe os dois nomes como aparecem no cardápio.");
  const describe=(p:Product)=>`${p.name}: ${money(p.price)}${p.detailsItems?.length?" · "+p.detailsItems.join(", "):p.description?" · "+p.description:" · composição ainda não detalhada"}`;
  return catalogAnswer("Diferença no cardápio",describe(a[0])+". "+describe(b[0])+".","A comparação considera os preços publicados, sem adicionais ou entrega.");
 }
 return null;
}
