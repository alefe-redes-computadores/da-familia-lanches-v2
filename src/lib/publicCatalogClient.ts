"use client";

export type PublicCatalogApiRecord = {
  id?: unknown;
  data?: unknown;
};

export type PublicCatalogPayload = {
  products?: PublicCatalogApiRecord[];
  addons?: PublicCatalogApiRecord[];
  categories?: PublicCatalogApiRecord[];
  generatedAt?: string | null;
  degraded?: boolean;
};

type State = {
  payload: PublicCatalogPayload | null;
  ready: boolean;
  error: string;
  refreshing: boolean;
};

let state: State = {
  payload: null,
  ready: false,
  error: "",
  refreshing: false,
};

let inflight: Promise<State> | null = null;
let recoveryFailures = 0;
let revision=0;
let lastConfirmedAt=0;
const REVALIDATE_ON_RETURN_MS=60_000;
const REQUEST_TIMEOUT_MS=12_000;
const listeners = new Set<(value: State) => void>();

const emit = () => listeners.forEach((listener) => listener(state));

async function load(force = false): Promise<State> {
  if (inflight) return inflight;
  if (state.ready && !force && Date.now()-lastConfirmedAt<REVALIDATE_ON_RETURN_MS) return state;
  const requestedRevision=revision;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS);
  const request=Promise.resolve().then(()=>fetch("/api/public/catalog", {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal:controller.signal,
  })).then(async (response) => {
    if (!response.ok) throw new Error(`catalog_http_${response.status}`);
    const payload = await response.json() as PublicCatalogPayload;
    if (!payload || payload.degraded===true || typeof payload.generatedAt!=="string" || !Number.isFinite(Date.parse(payload.generatedAt)) || Date.now()-Date.parse(payload.generatedAt)>60*60_000 || Date.parse(payload.generatedAt)>Date.now()+30_000 || !Array.isArray(payload.products) || !Array.isArray(payload.addons) || !Array.isArray(payload.categories)) {
      throw new Error("catalog_payload_invalid");
    }
    return payload;
  }).then(payload=>{
    // A GET started before an acknowledged mutation cannot overwrite it.
    if(requestedRevision!==revision)return state;
    recoveryFailures=0;
    lastConfirmedAt=Date.now();
    state={payload,ready:true,error:"",refreshing:false};
    emit();
    return state;
  }).catch(()=>{
    if(requestedRevision!==revision)return state;
    recoveryFailures=Math.min(recoveryFailures+1,4);
    state={payload: state.payload,ready:true,error:"Não foi possível atualizar o cardápio agora.",refreshing:false};
    emit();
    return state;
  }).finally(()=>{
    clearTimeout(timer);
    if(inflight===request){
      inflight=null;
      if(state.refreshing){state={...state,refreshing:false};emit();}
    }
  });
  inflight=request;
  state={...state,refreshing:true};
  emit();
  return request;
}

// Sem polling: tenta recuperar somente em online/retorno de aba e se houve erro.
// Inscricao unica evita ouvintes e requests por card ou componente.
const RECOVERY_COOLDOWN_MS = 30_000;
let lastRecoveryAt = 0;
function recoverOnConnection() {
  if (!listeners.size || inflight || (!state.error && Date.now()-lastConfirmedAt<REVALIDATE_ON_RETURN_MS)) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  const now = Date.now();
  const cooldown = Math.min(5 * 60_000, RECOVERY_COOLDOWN_MS * (2 ** Math.max(0, recoveryFailures - 1)));
  if (now - lastRecoveryAt < cooldown) return;
  lastRecoveryAt = now;
  void load(true);
}
function recoverOnVisibility() {
  if (document.visibilityState === "visible") recoverOnConnection();
}

export function subscribePublicCatalog(listener: (value: State) => void) {
  const first = listeners.size === 0;
  listeners.add(listener);
  if (first && typeof window !== "undefined") {
    window.addEventListener("online", recoverOnConnection);
    document.addEventListener("visibilitychange", recoverOnVisibility);
  }
  listener(state);
  void load();
  recoverOnConnection();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("online", recoverOnConnection);
      document.removeEventListener("visibilitychange", recoverOnVisibility);
    }
  };
}

export function readPublicCatalog() {
  return state;
}

export function patchPublicCatalogProduct(id: string, data: Record<string, unknown>) {
  const payload = state.payload;
  if (!payload) return false;
  const current = Array.isArray(payload.products) ? payload.products : [];
  const index = current.findIndex((item) => String(item?.id ?? "") === id);
  const previous = index >= 0 && current[index]?.data && typeof current[index].data === "object"
    ? current[index].data as Record<string, unknown> : {};
  const record = { id, data: { ...previous, ...data, id } };
  const products = [...current];
  if (index >= 0) products[index] = record; else products.push(record);
  revision++;
  state = { ...state, payload: { ...payload, products }, ready: true };
  emit();
  return true;
}

export function reloadPublicCatalog() {
  // Preserve previous error and content until a confirmed replacement arrives.
  return load(true);
}

/** After a confirmed admin mutation, a previously issued GET is no longer
 * authoritative. Await it, then coalesce the replacement read; no parallel scan. */
export function reloadPublicCatalogAfterMutation(){
  revision++;
  state={...state,error:state.error||"O cardápio precisa de atualização."};
  const pending=inflight;
  emit();
  return pending?pending.then(()=>load(true)):load(true);
}
