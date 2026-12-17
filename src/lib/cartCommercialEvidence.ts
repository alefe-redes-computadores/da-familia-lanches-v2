type Line={id:string;price:number;quantity:number;selectedAddons?:readonly {price:number}[]};
type Reference={oldPrice?:number;disponivel?:boolean};
type History={loading:boolean;error:string;initialized:boolean;total:number};
/** Savings use the amount actually in the cart, excluding additional choices.
 * An old catalog price cannot certify an unreviewed or stale cart. */
export function confirmedCartSavings(lines:readonly Line[],catalog:ReadonlyMap<string,Reference>,confirmed:boolean):number{
 if(!confirmed)return 0;
 let cents=0;
 for(const line of lines){
  const ref=catalog.get(line.id),old=ref?.oldPrice;
  if(!ref||ref.disponivel===false||typeof old!=="number"||!Number.isFinite(old)||old<=0||!Number.isFinite(line.price)||line.price<0||!Number.isSafeInteger(line.quantity)||line.quantity<1)continue;
  const addons=line.selectedAddons??[];
  if(addons.some(a=>!Number.isFinite(a.price)||a.price<0))continue;
  const base=Math.round(line.price*100)-addons.reduce((sum,a)=>sum+Math.round(a.price*100),0);
  if(base<0)continue;
  cents+=Math.max(0,Math.round(old*100)-base)*line.quantity;
 }
 return Number.isSafeInteger(cents)?cents/100:0;
}
export function confirmedFirstPurchase(hasUser:boolean,history:History):boolean{
 return hasUser&&!history.loading&&!history.error&&history.initialized&&history.total===0;
}
export type CouponEvidence={uid:string;subtotal:number};
export function couponEvidenceMatches(evidence:CouponEvidence|null,uid:string,subtotal:number):boolean{
 return Boolean(evidence&&evidence.uid===uid&&Number.isFinite(subtotal)&&subtotal>=0&&Math.round(evidence.subtotal*100)===Math.round(subtotal*100));
}
