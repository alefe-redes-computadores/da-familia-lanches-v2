import type { PixMoment } from "@/lib/pixMoment"; // só o tipo: o rascunho não carrega outros módulos
export type CheckoutDraft = {
  version: 2;
  updatedAt: number;
  step: 1 | 2;
  deliveryMode: "delivery" | "pickup";
  customerName: string;
  userPhone: string;
  cep: string;
  rua: string;
  bairro: string;
  numero: string;
  complemento: string;
  referencia: string;
  method: "pix" | "cartao" | "dinheiro";
  /** Quando o cliente escolheu pagar o Pix. Rascunho sem a escolha não presume nenhuma. */
  pixMoment?: PixMoment | "";
  troco: string;
  orderObservation: string;
  receiveOrderEmail?: boolean;
  /** true somente quando o cliente alterou o e-mail; rascunhos antigos (default true) não reativam o e-mail. */
  receiveOrderEmailExplicit?: boolean;
  couponCode: string;
  /** O cupom estava aplicado: ao recuperar o rascunho ele é conferido e reaplicado. */
  couponApplied?: boolean;
  /** Onde deixar (combinado). A faixa de horário não volta: ela envelhece. */
  dropoff?: string;
  scheduledFor: string;
};

const PREFIX = "dfl:checkout-draft:";
const MAX_AGE = 72 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW = 60_000;
const MAX_DRAFT_BYTES = 16_384;
const DRAFT_FIELDS = ["customerName", "userPhone", "cep", "rua", "bairro", "numero", "complemento", "referencia", "troco", "orderObservation", "couponCode", "scheduledFor"] as const;

/** Dados locais são não-confiáveis: PWA antigo, armazenamento truncado ou relógio alterado. */
function isValidDraft(value: unknown): value is CheckoutDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const draft = value as Partial<CheckoutDraft>;
  const timestamp = Number(draft.updatedAt);
  if (draft.version !== 2 || typeof draft.updatedAt !== "number" || !Number.isFinite(timestamp) || timestamp <= 0 ||
      timestamp > Date.now() + MAX_CLOCK_SKEW || Date.now() - timestamp > MAX_AGE) return false;
  if (draft.step !== 1 && draft.step !== 2) return false;
  if (draft.deliveryMode !== "delivery" && draft.deliveryMode !== "pickup") return false;
  if (draft.method !== "pix" && draft.method !== "cartao" && draft.method !== "dinheiro") return false;
  if(draft.receiveOrderEmail!==undefined&&typeof draft.receiveOrderEmail!=="boolean")return false;
  if(draft.receiveOrderEmailExplicit!==undefined&&typeof draft.receiveOrderEmailExplicit!=="boolean")return false;
  if(draft.couponApplied!==undefined&&typeof draft.couponApplied!=="boolean")return false;
  if(draft.dropoff!==undefined&&typeof draft.dropoff!=="string")return false;
  if(draft.pixMoment!==undefined&&draft.pixMoment!==""&&draft.pixMoment!=="antecipado"&&draft.pixMoment!=="entrega")return false;
  return DRAFT_FIELDS.every((key) => typeof draft[key] === "string" && (draft[key] as string).length <= 1024);
}


function storageKey(uid?: string | null) {
  return `${PREFIX}${uid || "guest"}`;
}

export function saveCheckoutDraft(
  uid: string | null | undefined,
  draft: Omit<CheckoutDraft, "version" | "updatedAt">,
) {
  if (typeof window === "undefined") return;

  try {
    const payload: CheckoutDraft = {
      ...draft,
      version: 2,
      updatedAt: Date.now(),
    };

    window.localStorage.setItem(
      storageKey(uid),
      JSON.stringify(payload),
    );
  } catch {
    // Checkout continua funcionando mesmo se storage estiver indisponível.
  }
}

export function readCheckoutDraft(
  uid?: string | null,
): CheckoutDraft | null {
  if (typeof window === "undefined") return null;

  try {
    const key = storageKey(uid);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    if (raw.length > MAX_DRAFT_BYTES) {
      window.localStorage.removeItem(key);
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isValidDraft(parsed)) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    // Dados incompletos não podem bloquear o checkout. Próxima abertura começa limpa.
    try { window.localStorage.removeItem(storageKey(uid)); } catch {}
    return null;
  }
}

export function clearCheckoutDraft(uid?: string | null) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(storageKey(uid));
  } catch {}
}

/** Explicit local recovery only. Never overwrites a valid account draft or transfers order ownership. */
export function migrateGuestCheckoutDraft(uid:string,authorized=false):"imported"|"conflict"|"unavailable"|"not_authorized"{
  if(!authorized||!uid)return"not_authorized";
  if(typeof window==="undefined")return"unavailable";
  try{
    const guest=readCheckoutDraft(null);
    if(!guest)return"unavailable";
    if(readCheckoutDraft(uid))return"conflict";
    const guestKey=storageKey(null),userKey=storageKey(uid);
    const raw=window.localStorage.getItem(guestKey);
    const serialized=JSON.stringify(guest);
    if(!raw||JSON.stringify(JSON.parse(raw))!==serialized)return"unavailable";
    window.localStorage.setItem(userKey,serialized);
    // Only discard the source after exact readback; another tab's new draft wins.
    if(window.localStorage.getItem(userKey)!==serialized)return"unavailable";
    if(window.localStorage.getItem(guestKey)===raw){
      try{window.localStorage.removeItem(guestKey)}catch{/* copy already confirmed; keep source */}
    }
    return"imported";
  }catch{return"unavailable"}
}

export function checkoutDraftAgeMinutes(draft: { updatedAt?: number } | null | undefined): number | null {
  const updatedAt = Number(draft?.updatedAt);
  if (!Number.isFinite(updatedAt) || updatedAt <= 0) return null;
  return Math.max(0, Math.floor((Date.now() - updatedAt) / 60000));
}

const PREFERRED_MODE_KEY = "dfl:modo-preferido";
/** Escolha feita na conversa com o Bão: o checkout aplica uma vez, ao abrir. */
export function setPreferredDeliveryMode(mode: "pickup" | "delivery") {
  try { window.sessionStorage.setItem(PREFERRED_MODE_KEY, mode); } catch { /* sem armazenamento */ }
}
export function takePreferredDeliveryMode(): "pickup" | "delivery" | null {
  try {
    const value = window.sessionStorage.getItem(PREFERRED_MODE_KEY);
    window.sessionStorage.removeItem(PREFERRED_MODE_KEY);
    return value === "pickup" || value === "delivery" ? value : null;
  } catch { return null; }
}
