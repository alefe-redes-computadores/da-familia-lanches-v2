"use client";

import { useEffect, useMemo, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { useAuthStore } from "@/store/auth.store";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";

type Summary = {
  total: number;
  completed: number;
  cancelled: number;
  initialized: boolean;
  loading: boolean;
  error: string;
};

type SharedEntry = {
  summary: Summary;
  loadedAt: number;
  inflight: Promise<void> | null;
  terminalPending:boolean;
  listeners: Set<(summary: Summary) => void>;
};

const CACHE_MS = 5 * 60 * 1000;

const empty: Summary = {
  total: 0,
  completed: 0,
  cancelled: 0,
  initialized: false,
  loading: false,
  error: "",
};

const entries = new Map<string, SharedEntry>();

function entryFor(uid: string): SharedEntry {
  let entry = entries.get(uid);

  if (!entry) {
    entry = {
      summary: { ...empty, loading: true },
      loadedAt: 0,
      inflight: null,
      terminalPending:false,
      listeners: new Set(),
    };
    entries.set(uid, entry);
  }

  return entry;
}

function emit(entry: SharedEntry) {
  entry.listeners.forEach((listener) => listener(entry.summary));
}

async function readSummaryDocument(uid: string) {
  const { fs, db } = await loadFirestore();
  const snapshot = await fs.getDoc(fs.doc(db, "Usuarios", uid, "Loyalty", "state"));
  if(snapshot.metadata?.fromCache||snapshot.metadata?.hasPendingWrites)throw Error("SUMMARY_NOT_CONFIRMED");
  const data = snapshot.data() ?? {};
  const count=(value:unknown,optional=false)=>{if(optional&&value===undefined)return 0;if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)throw Error("SUMMARY_INVALID_COUNT");return value;};
  const initialized=data.initialized===true;
  const total=initialized?count(data.totalOrders):0,completed=initialized?count(data.completedOrders):0,cancelled=initialized?count(data.cancelledOrders,true):0;
  if(completed+cancelled>total)throw Error("SUMMARY_INVALID_COUNTS");

  return {
    total, completed, cancelled, initialized,
    loading: false,
    error: "",
  } satisfies Summary;
}

async function loadSummary(
  user: NonNullable<ReturnType<typeof useAuthStore.getState>["currentUser"]>,
  force = false,
) {
  const uid = user.uid;
  const entry = entryFor(uid);

  if (!force && entry.loadedAt && Date.now() - entry.loadedAt < CACHE_MS) {
    return;
  }

  if (entry.inflight) return entry.inflight;

  entry.summary = { ...entry.summary, loading: true, error: "" };
  emit(entry);

  entry.inflight = (async () => {
    try {
      /*
       * O endpoint só executa as aggregations na primeira inicialização.
       * Depois disso ele custa apenas a leitura do documento Loyalty/state.
       *
       * A chamada é compartilhada em nível de módulo, portanto Cart,
       * Rewards e insights não disparam backfills concorrentes.
       */
      const token = await user.getIdToken();
      const response = await fetch("/api/customer/order-summary", {
        headers: { authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (!response.ok) throw new Error("SUMMARY_FAILED");

      const confirmed=await readSummaryDocument(uid);
      if(entry.terminalPending)return;
      entry.summary = confirmed;
      entry.loadedAt = Date.now();
      emit(entry);
    } catch (reason) {
      if(entry.terminalPending)return;
      console.error(reason);
      entry.loadedAt=0;
      entry.summary = {
        ...entry.summary,
        loading: false,
        error: "Não foi possível carregar seu resumo agora.",
      };
      emit(entry);
    } finally {
      entry.inflight = null;
      if(entry.terminalPending){
        entry.terminalPending=false;entry.loadedAt=0;
        if(entry.listeners.size&&useAuthStore.getState().currentUser?.uid===uid)void loadSummary(user,true);
      }
    }
  })();

  return entry.inflight;
}

function invalidate(uid: string) {
  const entry = entries.get(uid);
  if (entry) entry.loadedAt = 0;
}

export function useCustomerOrderStats() {
  const currentUser = useAuthStore((state) => state.currentUser);
  const { activeOrders } = useCustomerOrders(currentUser);

  const uid=currentUser?.uid??"";
  const [ownedSummary,setOwnedSummary]=useState<{uid:string;value:Summary}>(()=>({uid,value:uid?entryFor(uid).summary:empty}));
  const summary=ownedSummary.uid===uid?ownedSummary.value:{...empty,loading:Boolean(uid)};

  useEffect(() => {
    if (!currentUser) {
      setOwnedSummary({uid:"",value:empty});
      return;
    }

    const user = currentUser;
    const entry = entryFor(user.uid);

    const publish=(value:Summary)=>setOwnedSummary({uid:user.uid,value});
    entry.listeners.add(publish);
    publish(entry.summary);
    void loadSummary(user);

    const refresh = (event:Event) => {
      const owner=(event as CustomEvent<{uid?:string}>).detail?.uid;
      if(owner&&owner!==user.uid)return;
      invalidate(user.uid);
      if(entry.inflight){entry.terminalPending=true;return;}
      void loadSummary(user, true);
    };

    window.addEventListener("dfl:customer-order-terminal", refresh);

    return () => {
      entry.listeners.delete(publish);
      window.removeEventListener("dfl:customer-order-terminal", refresh);
    };
  }, [currentUser?.uid]);

  return useMemo(
    () => ({
      retry:()=>{if(currentUser)void loadSummary(currentUser,true);},
      total: summary.total,
      completed: summary.completed,
      cancelled: summary.cancelled,
      active: activeOrders.length,
      loading: summary.loading,
      error: summary.error,
      initialized: summary.initialized,
    }),
    [summary, activeOrders.length, currentUser],
  );
}
