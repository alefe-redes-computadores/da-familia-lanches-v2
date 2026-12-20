import type { CommercialSettings } from "@/lib/commercialSettings";

const cents=(value:number):number|null=>{
 if(!Number.isFinite(value)||value<0)return null;
 const result=Math.round(value*100);
 return Number.isSafeInteger(result)?result:null;
};
export const normalizeBenefitDistrict=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export function deliveryBenefitThreshold(settings:CommercialSettings,district:string):number|null {
 if(!settings.freeDeliveryEnabled)return null;
 const key=normalizeBenefitDistrict(district);
 const special=Boolean(key)&&settings.freeNeighborhoods.some(name=>normalizeBenefitDistrict(name)===key);
 const target=cents(special?settings.neighborhoodMinimum:settings.globalMinimum);
 return target===null?null:target/100;
}
export type DeliveryBenefit={
 state:"pickup"|"unavailable"|"address_needed"|"estimate"|"pending"|"threshold"|"rate_zero"|"paid";
 threshold:number|null; missing:number|null; progress:number|null; fee:number|null;
};
export function projectDeliveryBenefit(
 settings:CommercialSettings|null,
 subtotal:number,
 context:{mode:"pickup"|"delivery";district:string;quoteConfirmed:boolean;referenceFee?:number;estimate?:boolean}
):DeliveryBenefit {
 const blank=(state:DeliveryBenefit["state"],fee:number|null=null):DeliveryBenefit=>({state,threshold:null,missing:null,progress:null,fee});
 if(context.mode==="pickup")return blank("pickup",0);
 if(!settings||cents(subtotal)===null)return blank("unavailable");
 const amount=cents(subtotal)!;
 const district=normalizeBenefitDistrict(context.district);
 if(!district){
  // A district-dependent price cannot be represented by a single progress bar.
  if(settings.freeDeliveryEnabled&&settings.freeNeighborhoods.length&&cents(settings.neighborhoodMinimum)!==cents(settings.globalMinimum))return blank("address_needed");
  if(!context.estimate)return blank("pending");
 }
 const threshold=deliveryBenefitThreshold(settings,context.district);
 const target=threshold===null?null:cents(threshold);
 const missing=target===null?null:Math.max(0,target-amount);
 const progress=target===null?null:target===0?100:Math.min(100,amount/target*100);
 const values={threshold,missing:missing===null?null:missing/100,progress};
 if(context.estimate)return{state:"estimate",...values,fee:null};
 const fee=context.referenceFee===undefined?null:cents(context.referenceFee);
 if(!context.quoteConfirmed||!district||fee===null)return {state:"pending",...values,fee:null};
 if(fee===0)return {...values,state:"rate_zero",missing:null,progress:null,fee:0};
 if(missing===0)return {...values,state:"threshold",fee:0};
 return {...values,state:"paid",fee:fee/100};
}
