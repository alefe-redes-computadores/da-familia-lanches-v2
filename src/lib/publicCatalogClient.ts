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
  /** true = conteúdo veio do último cardápio confirmado guardado no aparelho e ainda aguarda confirmação do servidor. */
  stale?: boolean;
};

let state: State = {
  payload: null,
  ready: false,
  error: "",
  refreshing: false,
};

// Continuidade visual: o último cardápio CONFIRMADO fica guardado por pouco tempo no aparelho. Enquanto o servidor
// confirma, a vitrine reaproveita esse conteúdo (marcado como stale: nunca vale como confirmado para carrinho/checkout).
const SNAPSHOT_KEY = "dfl:public-catalog:v1";
const SNAPSHOT_MAX_AGE_MS = 30 * 60_000;
function readStoredSnapshot(): PublicCatalogPayload | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { savedAt?: number; payload?: PublicCatalogPayload };
    const p = saved?.payload;
    if (!saved?.savedAt || Date.now() - saved.savedAt > SNAPSHOT_MAX_AGE_MS || Date.now() < saved.savedAt) return null;
    if (!p || p.degraded === true || !Array.isArray(p.products) || !p.products.length || !Array.isArray(p.addons) || !Array.isArray(p.categories)) return null;
    return p;
  } catch { return null; }
}
function storeSnapshot(payload: PublicCatalogPayload) {
  try { window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ savedAt: Date.now(), payload })); } catch { /* armazenamento indisponível: segue sem continuidade */ }
}

let inflight: Promise<State> | null = null;
let recoveryFailures = 0;
let revision=0;
let lastConfirmedAt=0;
const REVALIDATE_ON_RETURN_MS=60_000;
const REQUEST_TIMEOUT_MS=12_000;
const listeners = new Set<(value: State) => void>();

const emit = () => listeners.forEach((listener) => listener(state));

// `direct` pula o cache da borda (endereço próprio): usado depois de mudança do Gestor ou de recusa do pedido.
async function load(force = false, direct = false): Promise<State> {
  if (inflight) return inflight;
  if (state.ready && !state.stale && !force && Date.now()-lastConfirmedAt<REVALIDATE_ON_RETURN_MS) return state;
  const requestedRevision=revision;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),REQUEST_TIMEOUT_MS);
  const request=Promise.resolve().then(()=>fetch(direct ? `/api/public/catalog?atual=${Date.now()}` : "/api/public/catalog", {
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
    state={payload,ready:true,error:"",refreshing:false,stale:false};
    storeSnapshot(payload);
    emit();
    return state;
  }).catch(()=>{
    if(requestedRevision!==revision)return state;
    recoveryFailures=Math.min(recoveryFailures+1,4);
    state={payload: state.payload,ready:true,error:"Não foi possível atualizar o cardápio agora.",refreshing:false,stale:false};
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

/** Cardápio lido pelo servidor para esta mesma página. */
export type CatalogSeed = { payload: PublicCatalogPayload; servedAt: number };
// HTML recém-entregue vale como confirmado; qualquer coisa mais velha (voltar do histórico, página guardada,
// relógio adiantado) aparece só como exibição e é reconfirmada antes de valer para a sacola.
const SEED_CONFIRMED_MS = 15_000;
const seedAge = (seed: CatalogSeed) => Date.now() - seed.servedAt;
const seedFresh = (seed: CatalogSeed) => seedAge(seed) > -30_000 && seedAge(seed) < SEED_CONFIRMED_MS;
/** Estado do primeiro desenho: igual no servidor e no navegador (sem relógio, para não divergir na hidratação). */
export function seededPublicCatalog(seed: CatalogSeed | null): State {
  if (typeof window !== "undefined" && (state.payload || state.ready)) return state;
  return seed ? { payload: seed.payload, ready: true, error: "", refreshing: false, stale: false } : state;
}
export function hydratePublicCatalog(seed: CatalogSeed) {
  if (state.ready || state.payload) return;
  const fresh = seedFresh(seed);
  state = { payload: seed.payload, ready: true, error: "", refreshing: false, stale: !fresh };
  if (fresh) { lastConfirmedAt = Date.now(); storeSnapshot(seed.payload); }
}

export function subscribePublicCatalog(listener: (value: State) => void) {
  const first = listeners.size === 0;
  listeners.add(listener);
  if (first && typeof window !== "undefined") {
    window.addEventListener("online", recoverOnConnection);
    document.addEventListener("visibilitychange", recoverOnVisibility);
  }
  if (first && !state.ready && !state.payload && !inflight) {
    const stored = readStoredSnapshot();
    if (stored) state = { payload: stored, ready: true, error: "", refreshing: false, stale: true };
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
  return load(true, true);
}

/** After a confirmed admin mutation, a previously issued GET is no longer
 * authoritative. Await it, then coalesce the replacement read; no parallel scan. */
export function reloadPublicCatalogAfterMutation(){
  revision++;
  state={...state,error:state.error||"O cardápio precisa de atualização."};
  const pending=inflight;
  emit();
  return pending?pending.then(()=>load(true,true)):load(true,true);
}
