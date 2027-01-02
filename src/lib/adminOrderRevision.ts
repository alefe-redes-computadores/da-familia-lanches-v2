/** Correções comerciais sobre linhas já contratadas. Não recalcula catálogo histórico.
 * Novas linhas são exclusivamente resolvidas por autoridade no servidor.
 * Valores só mudam quando cobrança pendente e condições contratadas verificáveis permitem. */
import { normalizarStatus } from "@/lib/orderUtils";
import { currentStatus } from "@/lib/fulfillment";
import { pixPaid } from "@/lib/integration/pixCustomerPolicy";

type Raw=Record<string,unknown>;
export type RevisionLine={quantity:number;observation:string};
const record=(v:unknown):Raw|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Raw:null;
const cents=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
const validQty=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=99;
const canonical=(v:unknown):unknown=>Array.isArray(v)?v.map(canonical):record(v)?Object.fromEntries(Object.keys(v as Raw).sort().map(k=>[k,canonical((v as Raw)[k])])):v??null;
export function revisionFingerprint(order:Raw) {
  // Only commercial facts: excludes tracking positions and ephemeral transport metadata.
  return JSON.stringify(canonical({items:order.itens,status:normalizarStatus(String(currentStatus(order)??"")),subtotal:order.subtotal,total:order.total,fee:order.taxaEntrega,discount:order.desconto,coupon:order.cupom,reward:order.rewardId,payment:order.metodoPagamento,paid:pixPaid(order),paymentStatus:order.paymentStatus,statusPagamento:order.statusPagamento,change:order.trocoPara,mode:order.tipoEntrega,tracking:order.deliveryTrackingEvent,terms:order.commercialTerms,deliverySnapshot:order.deliverySnapshot,pixConfirmation:order.dflPixConfirmationAt,revision:order.commercialRevision??0}));
}
export function revisionLines(order:Raw):RevisionLine[]|null {
  if(order.sourceSystem!=="dfl_site"||!["Em Produção","Pronto"].includes(normalizarStatus(String(currentStatus(order)??"")))||
    (order.deliveryTrackingEvent!==undefined&&/delivery\.(completed|failed|started)|route\.(started|completed)|position_changed/i.test(String(order.deliveryTrackingEvent))))return null;
  if(!Array.isArray(order.itens)||!order.itens.length||order.itens.length>80)return null;
  const rows=order.itens.map(record);
  if(rows.some(r=>!r||typeof r.id!=="string"||typeof r.name!=="string"||!validQty(r.quantity)||r.quantity===0||cents(r.price)===null))return null;
  return rows.map(r=>({quantity:Number(r!.quantity),observation:String(r!.observation??"")}));
}
type RevisionAuthority={additions?:Raw[]};
function repriceTerms(order:Raw,subtotal:number,oldSubtotal:number,fee:number,discount:number){
 const terms=record(order.commercialTerms);
 if(!terms||terms.version!==1||terms.mode!==order.tipoEntrega||terms.district!==(order.tipoEntrega==="pickup"?"":record(order.deliverySnapshot)?.district))throw Error("REVISION_TERMS_REVIEW");
 const rate=cents(terms.deliveryBaseFee), threshold=terms.deliveryThreshold===null?null:cents(terms.deliveryThreshold);
 if(rate===null||terms.deliveryThreshold!==null&&threshold===null)throw Error("REVISION_TERMS_REVIEW");
 if(order.tipoEntrega==="pickup"&&(rate!==0||threshold!==null))throw Error("REVISION_TERMS_REVIEW");
 const quoted=(sub:number)=>order.tipoEntrega==="pickup"||threshold!==null&&sub>=threshold?0:rate;
 const benefit=record(terms.discount);
 const calc=(sub:number)=>{
   if(!benefit){if(terms.discount!==null||order.cupom||order.rewardId||discount!==0)throw Error("REVISION_TERMS_REVIEW");return 0;}
   const min=cents(benefit.minOrder);
   if(min===null||sub<min||typeof benefit.value!=="number"||!Number.isFinite(benefit.value)||benefit.value<0||
      !["percent","fixed"].includes(String(benefit.type))||!(order.cupom||order.rewardId))throw Error("REVISION_BENEFIT_REVIEW");
   const amount=benefit.type==="percent"?Math.round(sub*benefit.value/100):cents(benefit.value);
   if(amount===null||!Number.isSafeInteger(amount))throw Error("REVISION_TERMS_REVIEW");
   return Math.min(sub,amount);
 };
 if(quoted(oldSubtotal)!==fee||calc(oldSubtotal)!==discount)throw Error("REVISION_TERMS_REVIEW");
 const nextFee=quoted(subtotal),nextDiscount=calc(subtotal);
 // Never silently withdraw an already contracted free-delivery benefit.
 if(nextFee>fee)throw Error("REVISION_BENEFIT_REVIEW");
 return {fee:nextFee,discount:nextDiscount};
}
export function reviseExistingOrderLines(order:Raw,base:string,changes:unknown,authority:RevisionAuthority={}) {
  if(revisionFingerprint(order)!==base)throw Error("REVISION_STALE");
  const rows=revisionLines(order);
  if(!rows||!Array.isArray(changes)||changes.length!==rows.length)throw Error("REVISION_UNAVAILABLE");
  const stored=order.itens as Raw[];
  const previousSubtotal=cents(order.subtotal),previousTotal=cents(order.total),fee=cents(order.taxaEntrega),discount=cents(order.desconto);
  if(previousSubtotal===null||previousTotal===null||fee===null||discount===null||
    stored.reduce((sum,item)=>sum+cents(item.price)!*Number(item.quantity),0)!==previousSubtotal||
    previousSubtotal+fee-discount!==previousTotal)throw Error("REVISION_TOTAL_UNVERIFIED");
  const next:Raw[]=[];
  for(let i=0;i<stored.length;i++){
    const patch=record(changes[i]),item=stored[i],old=rows[i];
    if(!patch||Object.keys(patch).some(k=>k!=="quantity"&&k!=="observation")||!validQty(patch.quantity)||
       typeof patch.observation!=="string"||patch.observation.length>500)throw Error("REVISION_INVALID");
    const qty=patch.quantity;
    if(qty!==old.quantity){
      // Entitlement, linked offers and historical/uncertain components cannot be silently changed.
      if(stored.some(line=>line.upsellSourceId||line.upsellSourceCartId)||(!order.commercialTerms&&(order.cupom||order.rewardId||discount>0)))
        throw Error("REVISION_BENEFIT_REVIEW");
      if(item.compositionSnapshotVersion!==2||Number(item.compositionMissingCount||0)>0||!Array.isArray(item.components))
        throw Error("REVISION_COMPOSITION_REVIEW");
      if(qty===0)continue;
      const components=item.components.map(raw=>{
        const component=record(raw);
        if(!component||typeof component.quantity!=="number"||!Number.isSafeInteger(component.quantity)||component.quantity<=0||component.quantity%old.quantity!==0)
          throw Error("REVISION_COMPOSITION_REVIEW");
        const quantity=component.quantity/old.quantity*qty;
        if(!Number.isSafeInteger(quantity))throw Error("REVISION_COMPOSITION_REVIEW");
        return {...component,quantity};
      });
      next.push({...item,quantity:qty,components,observation:patch.observation.trim()});
    }else next.push({...item,observation:patch.observation.trim()});
  }
  const additions=authority.additions??[];
  if(additions.length&&stored.some(line=>line.upsellSourceId||line.upsellSourceCartId))throw Error("REVISION_BENEFIT_REVIEW");
  if(additions.length&& !order.commercialTerms&&(order.cupom||order.rewardId||discount>0))throw Error("REVISION_BENEFIT_REVIEW");
  if(additions.length+next.length>80||additions.some(i=>!validQty(i.quantity)||i.quantity===0||cents(i.price)===null||i.compositionSnapshotVersion!==2))throw Error("REVISION_INVALID");
  next.push(...additions);
  if(!next.length)throw Error("REVISION_EMPTY");
  const subtotal=next.reduce((sum,item)=>sum+cents(item.price)!*Number(item.quantity),0);
  if(!Number.isSafeInteger(subtotal)||subtotal<=0)throw Error("REVISION_INVALID");
  let nextFee=fee,nextDiscount=discount;
  if(subtotal!==previousSubtotal&&order.commercialTerms){
    const reconciled=repriceTerms(order,subtotal,previousSubtotal,fee,discount);nextFee=reconciled.fee;nextDiscount=reconciled.discount;
  }
  const total=subtotal+nextFee-nextDiscount;
  if(total!==previousTotal){
    if((!order.commercialTerms&&(order.tipoEntrega!=="pickup"||fee!==0||discount!==0||order.cupom||order.rewardId))||order.metodoPagamento!=="dinheiro"||pixPaid(order)||order.dflPixConfirmationAt||
       [order.paymentStatus,order.statusPagamento].some(v=>v!==undefined&&v!==null&&v!==""&&!/^(pending|pendente|unpaid|nao pago)$/i.test(String(v))))
      throw Error("REVISION_PAYMENT_REVIEW");
    if(order.trocoPara!=null&&String(order.trocoPara).trim()){
      const value=Number(String(order.trocoPara).replace(",","."));
      if(!Number.isFinite(value)||Math.round(value*100)<total)throw Error("REVISION_CHANGE_REVIEW");
    }
  }
  const changed=additions.length>0||next.length!==stored.length||next.some((item,index)=>item.quantity!==stored[index].quantity||String(item.observation??"")!==String(stored[index].observation??""));
  return {changed,itens:next,subtotal:subtotal/100,total:total/100,taxaEntrega:nextFee/100,desconto:nextDiscount/100};
}
