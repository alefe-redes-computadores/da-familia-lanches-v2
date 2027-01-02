import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { deliveryBenefitThreshold, normalizeBenefitDistrict } from "@/lib/one/deliveryBenefit";

export type CommercialSettings = {
  freeDeliveryEnabled: boolean;
  globalMinimum: number;
  neighborhoodMinimum: number;
  freeNeighborhoods: string[];
};
export const DEFAULT_COMMERCIAL_SETTINGS: CommercialSettings = {
  freeDeliveryEnabled: true,
  globalMinimum: 80,
  neighborhoodMinimum: 0,
  freeNeighborhoods: [],
};
export const normalizeCommercialText = normalizeBenefitDistrict;
const safeMoney = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};
export function normalizeCommercialSettings(data?: Record<string, unknown>): CommercialSettings {
  if (!data) return DEFAULT_COMMERCIAL_SETTINGS;
  return {
    freeDeliveryEnabled: data.freeDeliveryEnabled !== false,
    globalMinimum: safeMoney(data.globalMinimum, 80),
    neighborhoodMinimum: safeMoney(data.neighborhoodMinimum, 0),
    freeNeighborhoods: Array.isArray(data.freeNeighborhoods)
      ? data.freeNeighborhoods.map(String).map((v) => v.trim()).filter(Boolean).slice(0, 100)
      : [],
  };
}
const COMMERCIAL_CACHE_TTL = 60_000;
let commercialCache: { at: number; value: CommercialSettings; published:boolean } | null = null;
let commercialInflight: Promise<CommercialSettings> | null = null;

export async function getCommercialSettings(forceFresh = false) {
  if (!forceFresh && commercialCache && Date.now() - commercialCache.at < COMMERCIAL_CACHE_TTL) {
    return commercialCache.value;
  }
  if (!forceFresh && commercialInflight) return commercialInflight;

  const request = getDoc(doc(db, "settings", "commercial"))
    .then((snap) => {
      if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites)throw Error("COMMERCIAL_SETTINGS_NOT_CONFIRMED");
      const raw=snap.exists()?snap.data():undefined;
      const value=normalizeCommercialSettings(raw);
      const explicitMoney=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0;
      const published=Boolean(raw&&typeof raw.freeDeliveryEnabled==="boolean"&&(!raw.freeDeliveryEnabled||
        explicitMoney(raw.globalMinimum)&&Array.isArray(raw.freeNeighborhoods)&&raw.freeNeighborhoods.every((v:unknown)=>typeof v==="string"&&v.trim())&&(!raw.freeNeighborhoods.length||explicitMoney(raw.neighborhoodMinimum))));
      commercialCache = { at: Date.now(), value,published };
      return value;
    })
    .finally(() => {
      if (commercialInflight === request) commercialInflight = null;
    });

  if (!forceFresh) commercialInflight = request;
  return request;
}

/** Advice requires explicitly published terms. The existing checkout policy is
 * not changed; a fallback/default is not a published commercial claim. */
export async function getConfirmedCommercialSettings():Promise<CommercialSettings|null>{
 const value=await getCommercialSettings();
 return commercialCache?.value===value&&commercialCache.published?value:null;
}
export function invalidateCommercialSettingsCache() {
  commercialCache = null;
}
export function freeDeliveryThreshold(settings: CommercialSettings, district: string) {
  return deliveryBenefitThreshold(settings,district);
}
