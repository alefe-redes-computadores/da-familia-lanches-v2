/** Tipos, constantes e utilitários puros do checkout. */
import { type CheckoutPaymentMethod } from "@/lib/checkoutPaymentMethods";
import { getDoc, doc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { SAFE_DEFAULT_DELIVERY_FEE, type DeliveryRate, getDefaultDeliveryFee } from "@/lib/deliveryRates";

export type PaymentMethod = CheckoutPaymentMethod;
export type DeliveryMode = "delivery" | "pickup";
export const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const DEFAULT_DELIVERY_FEE = SAFE_DEFAULT_DELIVERY_FEE;
export const DELIVERY_CACHE_TTL = 5 * 60_000;
export let deliveryTableCache: { at: number; list: DeliveryRate[]; defaultFee: number } | null = null;
export let deliveryTableInflight: Promise<{ list: DeliveryRate[]; defaultFee: number }> | null = null;
export async function getDeliveryTableCached() {
  if (deliveryTableCache && Date.now() - deliveryTableCache.at < DELIVERY_CACHE_TTL) return deliveryTableCache;
  if (deliveryTableInflight) return deliveryTableInflight;
  deliveryTableInflight = Promise.all([
    getDoc(doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela")),
    getDefaultDeliveryFee(true),
  ]).then(([snap, defaultFee]) => {
    if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites)throw Error("DELIVERY_TABLE_NOT_CONFIRMED");
    const list = snap.exists() && Array.isArray(snap.data()?.data) ? snap.data().data as DeliveryRate[] : [];
    deliveryTableCache = { at: Date.now(), list, defaultFee };
    return deliveryTableCache;
  }).finally(() => { deliveryTableInflight = null; });
  return deliveryTableInflight;
}
export const money = (value: number) =>
  BRL.format(value);
export const normalizeText = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
