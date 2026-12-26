/** Explicit existing Site contract (client and server). Does not confirm a charge. */
export const CHECKOUT_PAYMENT_METHODS=["pix","cartao","dinheiro"] as const;
export type CheckoutPaymentMethod=typeof CHECKOUT_PAYMENT_METHODS[number];
export const CHECKOUT_PAYMENT_LABELS:Record<CheckoutPaymentMethod,string>={pix:"Pix",cartao:"Cartão",dinheiro:"Dinheiro"};
export function isCheckoutPaymentMethod(value:unknown):value is CheckoutPaymentMethod{
 return typeof value==="string"&&(CHECKOUT_PAYMENT_METHODS as readonly string[]).includes(value);
}
