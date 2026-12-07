// Client-side draft guard; the existing Firestore rules remain the write authority.
export function rewardDraftNumber(input:string):number|null {
 const s=input.trim();
 if(!s||!(/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(s)||/^\d+\.\d{1,2}$/.test(s)))return null;
 const n=Number(s.includes(",")?s.replace(/\./g,"").replace(",","."):/^\d{1,3}(?:\.\d{3})+$/.test(s)?s.replace(/\./g,""):s);
 return Number.isFinite(n)&&n>=0?n:null;
}
export function validateRewardDraft(d:{everyOrders:string;discountValue:string;minOrder:string;expiresDays:string;discountType:"fixed"|"percent"}){
 const everyOrders=rewardDraftNumber(d.everyOrders),discountValue=rewardDraftNumber(d.discountValue),minOrder=rewardDraftNumber(d.minOrder),expiresDays=rewardDraftNumber(d.expiresDays);
 if(everyOrders===null||!Number.isSafeInteger(everyOrders)||everyOrders<1||everyOrders>999)return {ok:false as const,message:"Informe de 1 a 999 pedidos por benefício."};
 if(discountValue===null||discountValue<=0||(d.discountType==="percent"&&discountValue>100))return {ok:false as const,message:"Informe um desconto positivo"+(d.discountType==="percent"?" de até 100%.":".")};
 if(minOrder===null)return {ok:false as const,message:"Informe um pedido mínimo válido (R$ 0,00 se não houver)."};
 if(expiresDays===null||!Number.isSafeInteger(expiresDays)||expiresDays>9999)return {ok:false as const,message:"Informe de 0 a 9999 dias de validade."};
 return {ok:true as const,value:{everyOrders,discountValue,minOrder,expiresDays}};
}
export function rewardConfigFingerprint(value:Record<string,unknown>|undefined){
 if(!value)return "missing";
 const keys=["active","title","description","everyOrders","discountType","discountValue","minOrder","expiresDays"];
 const rawTime=value.updatedAt as {seconds?:number;nanoseconds?:number}|undefined;
 return JSON.stringify([keys.map(k=>value[k]??null),rawTime?.seconds??null,rawTime?.nanoseconds??null]);
}
