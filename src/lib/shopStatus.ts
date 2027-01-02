import { loadFirestore } from "@/lib/firestoreClient";
import {
  DEFAULT_STORE_SETTINGS,
  evaluateStoreStatus,
  hasPublishedStoreAuthority,
  normalizeStoreSettings,
  type StoreSettings,
  type OperationalNotice,
} from "@/lib/storeSchedule";

export type ShopStatus = {
  isOpen: boolean;
  /** False until the server has supplied the effective schedule. */
  confirmed?: boolean;
  /** Explicit public configuration exists, separate from legacy fallback. */
  publicFactsConfirmed?:boolean;
  message: string;
  nextOpenLabel?: string;
  nextCloseLabel?: string;
  mode?: string;
  source?: string;
  /** Aberta à mão num momento em que o horário habitual estaria fechado. */
  outsideHours?: boolean;
  operationalNotice?:OperationalNotice|null;
  publicSchedule?: Pick<StoreSettings,"schedule"|"exceptions">&{timezone?:string};
};

type StoreSnapshot = {
  at: number;
  settings: StoreSettings;
  verified?:boolean;
  published?:boolean;
};

const CACHE_TTL = 20_000;
let cache: StoreSnapshot | null = null;
let inflight: Promise<StoreSnapshot> | null = null;

export const getScheduleShopStatus = (): ShopStatus =>
  ({...evaluateStoreStatus(DEFAULT_STORE_SETTINGS),confirmed:false});

export function statusFromSetting(raw: unknown): ShopStatus | null {
  if (raw == null) return null;
  return evaluateStoreStatus(
    normalizeStoreSettings(typeof raw === "boolean" ? { isOpen: raw } : raw),
  );
}

async function readStoreSettings(forceFresh = false): Promise<StoreSnapshot> {
  if (!forceFresh && cache && Date.now() - cache.at < CACHE_TTL) return cache;
  if (!forceFresh && inflight) return inflight;

  const request = loadFirestore()
    .then(({ fs, db }) => fs.getDoc(fs.doc(db, "settings", "loja")))
    .then((snapshot) => {
      // getDoc can return cached data while offline; never certify it as a fresh authority.
      if (snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites) throw Error("STORE_STATUS_NOT_CONFIRMED");
      const raw = snapshot.exists()?snapshot.data():null;
      const settings = snapshot.exists()
        ? normalizeStoreSettings(raw)
        : DEFAULT_STORE_SETTINGS;
      const next = { at: Date.now(), settings, verified:true, published:snapshot.exists()&&hasPublishedStoreAuthority(raw) };
      cache = next;
      return next;
    })
    .catch((error) => {
      console.warn("Status remoto indisponível", error);
      // DFL-R4:STATUS-AUTHORITY: confirmar pedido requer leitura fresca e confiável.
      // Nunca transformar falha de rede em uma autorização presumida para comprar.
      if (forceFresh) throw error;
      // Em leitura informativa, preserve a última configuração conhecida.
      // Renova apenas o TTL do cache para não reler continuamente durante a queda.
      const next = { at: Date.now(), settings: cache?.settings ?? DEFAULT_STORE_SETTINGS, verified:false };
      cache = next;
      return next;
    })
    .finally(() => {
      if (inflight === request) inflight = null;
    });

  if (!forceFresh) inflight = request;
  return request;
}

export async function getEffectiveShopStatus(): Promise<ShopStatus> {
  const { settings,verified,published } = await readStoreSettings(false);
  return {...evaluateStoreStatus(settings),confirmed:verified===true,publicFactsConfirmed:verified===true&&published===true,...(verified?{operationalNotice:settings.operationalNotice??null,publicSchedule:{timezone:settings.timezone,schedule:settings.schedule,exceptions:settings.exceptions.map(e=>({date:e.date,closed:e.closed,open:e.open,close:e.close}))}}:{})};
}

/**
 * Checkout precisa de status + permissão de teste.
 * Antes eram duas leituras independentes do mesmo settings/loja.
 * Agora ambos são derivados do MESMO snapshot.
 *
 * forceFresh=true é usado imediatamente antes de registrar o pedido.
 */
export async function getCheckoutStoreAccess(
  email: string | null | undefined,
  forceFresh = false,
) {
  const { settings,verified } = await readStoreSettings(forceFresh);
  if(forceFresh && verified!==true)throw Error("STORE_STATUS_NOT_CONFIRMED");
  return {
    status: evaluateStoreStatus(settings),
    testAccess: await checkoutTestAccess(settings.mode, email),
  };
}

/** A lista de contas de teste é privada: o servidor responde só sobre a conta que está logada. */
async function checkoutTestAccess(mode: string, email: string | null | undefined) {
  if (mode !== "test_open" || !email) return false;
  try {
    const { auth } = await import("@/lib/firebase");
    const token = await auth.currentUser?.getIdToken();
    if (!token) return false;
    const response = await fetch("/api/customer/test-access", { headers: { authorization: `Bearer ${token}` }, cache: "no-store" });
    return response.ok && (await response.json()).allowed === true;
  } catch { return false; }
}

export function invalidateShopStatusCache() {
  cache = null;
}
