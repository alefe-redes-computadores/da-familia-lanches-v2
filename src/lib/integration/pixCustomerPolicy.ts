/** Payment intent is informational; never infer settlement from a clipboard event. */
export function isPixOrder(order:Record<string,unknown>){
 return order.sourceSystem==='dfl_site'&&String(order.metodoPagamento??'').trim().toLowerCase()==='pix'&&!/cancel|reembols|devolv/i.test(String(order.status??'').normalize('NFD').replace(/[\u0300-\u036f]/g,''));
}
export function pixPaid(order:Record<string,unknown>){
 return order.isPaid===true||order.pago===true||['paid','pago','approved','aprovado','confirmed','confirmado'].includes(String(order.paymentStatus||order.statusPagamento||'').trim().toLowerCase());
}
export function validPixCopyAt(value:unknown):value is string{
 return typeof value==='string'&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=Date.now()+30000;
}

// Proof belongs to the current order and the original explicit confirmation.
export function pixMessageAuthority(order:Record<string,unknown>,occurredAt:string){
 return isPixOrder(order)&&pixPaid(order)&&order.dflPixNotifyRequested===true&&validPixCopyAt(order.dflPixConfirmationAt)&&order.dflPixConfirmationAt===occurredAt;
}

/** Reuse the order's existing explicit consent; confirmation is not a new opt-in. */
export function pixNoticeAuthorized(order:Record<string,unknown>,occurredAt:string){
 const consentAt=order.whatsappNotificationsConsentAt;
 return order.whatsappNotificationsConsent===true&&typeof consentAt==='string'&&Number.isFinite(Date.parse(consentAt))&&Number.isFinite(Date.parse(occurredAt))&&Date.parse(consentAt)<=Date.parse(occurredAt)&&order.whatsappNotificationsOptOut!==true&&order.whatsappOptOut!==true&&order.messagingOptOut!==true&&!order.whatsappNotificationsConsentRevokedAt;
}
