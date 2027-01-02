"use client";

import { withFulfillment } from "@/lib/fulfillment";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import {
  useEffect,
  useState,
} from "react";
import type { User } from "firebase/auth";
import { db } from "@/lib/firebase";
import { normalizarStatus } from "@/lib/orderUtils";
import type {
  CustomerOrder,
} from "@/hooks/useCustomerOrders";

type State = {
  order: CustomerOrder | null;
  loading: boolean;
  error: string;
  at: number;
};

const TTL = 10 * 60_000;
const cache = new Map<string, State>();
const inflight = new Map<string, Promise<State>>();
const refreshPending = new Set<string>();
const listeners = new Map<string, Set<(state: State) => void>>();

function emit(uid: string, state: State) {
  cache.set(uid, state);
  listeners.get(uid)?.forEach((listener) => listener(state));
}

async function readProjectedOrder(uid: string) {
  const summary = await getDoc(
    doc(
      db,
      "Usuarios",
      uid,
      "Loyalty",
      "state",
    ),
  );

  if(summary.metadata.fromCache||summary.metadata.hasPendingWrites)throw Error("LAST_ORDER_UNCONFIRMED");
  if (!summary.exists()) {
    return null;
  }

  const data = summary.data();
  const candidates = [
    data.lastCompletedOrderId,
    data.lastOrderId,
  ]
    .map((value) =>
      typeof value === "string"
        ? value.trim()
        : "",
    )
    .filter(Boolean);

  for (const orderId of [...new Set(candidates)]) {
    const snapshot = await getDoc(
      doc(db, "Pedidos", orderId),
    );

    if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)throw Error("LAST_ORDER_UNCONFIRMED");
    if (!snapshot.exists()) {
      continue;
    }

    const order = withFulfillment({
      ...snapshot.data(),
      id: snapshot.id,
    } as CustomerOrder);

    if (
      order.userId===uid && normalizarStatus(order.status) ===
      "Finalizado"
    ) {
      return order;
    }
  }

  return null;
}

async function readFallback(uid: string) {
  const snapshot = await getDocs(
    query(
      collection(db, "Pedidos"),
      where("userId", "==", uid),
      orderBy("data", "desc"),
      limit(20),
    ),
  );

  if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)throw Error("LAST_ORDER_UNCONFIRMED");
  // V79 R4: busca limitada por usuario e normalizacao de status.
  // O primeiro finalizado da lista ordenada e o ultimo concluido real.
  // Nunca filtramos por disponibilidade dos produtos atuais.
  const document = snapshot.docs.find((entry) =>
    entry.data().userId===uid && normalizarStatus(entry.data().status) === "Finalizado"
  );

  return document
    ? withFulfillment({
        ...document.data(),
        id: document.id,
      } as CustomerOrder)
    : null;
}

async function load(uid: string, force = false) {
  const known = cache.get(uid);

  if (
    !force &&
    known &&
    Date.now() - known.at < TTL
  ) {
    return known;
  }

  const pending = inflight.get(uid);

  if (pending) {
    if(force)refreshPending.add(uid);
    return pending;
  }

  const request = (async () => {
    try {
      // A projecao de fidelidade pode apontar para um pedido concluido antigo.
      // A consulta ordenada e a fonte de verdade para o ultimo concluido.
      // Caso a consulta esteja indisponivel, a projecao ainda oferece fallback.
      let order: CustomerOrder | null = null;
      let error = "";
      try {
        order = await readFallback(uid);
      } catch (fallbackError) {
        console.warn("[last-order] consulta ordenada indisponivel; tentando projecao", fallbackError);
        order = await readProjectedOrder(uid);
        // Projection can lag: do not claim that this is the latest completed order.
        error = "Não conseguimos confirmar o pedido mais recente agora.";
        if(!order)order=known?.order??null;
      }

      const state: State = {
        order,
        loading: false,
        error,
        at: error ? 0 : Date.now(),
      };

      emit(uid, state);
      return state;
    } catch (reason) {
      console.error(reason);

      const state: State = {
        order: known?.order ?? null,
        loading: false,
        error:
          "Não foi possível carregar seu último pedido agora.",
        at: 0,
      };

      emit(uid, state);
      return state;
    } finally {
      inflight.delete(uid);
      if(refreshPending.delete(uid)&&listeners.get(uid)?.size)void load(uid,true);
    }
  })();

  inflight.set(uid, request);
  return request;
}

export function useLastCustomerOrder(
  user: User | null | undefined,
  enabled = true,
) {
  const uid=user?.uid??"";
  const empty=(loading:boolean):State=>({order:null,loading,error:"",at:0});
  const [owned,setOwned]=useState<{uid:string;value:State}>(()=>({uid,value:uid?cache.get(uid)??empty(true):empty(false)}));
  const state=owned.uid===uid?owned.value:uid?empty(true):empty(false);

  useEffect(() => {
    if (!user) {
      setOwned({uid:"",value:empty(false)});
      return;
    }
    // Nao consultar historico para montar card oculto por um pedido ativo.
    if (!enabled) return;

    const uid = user.uid;

    let bucket = listeners.get(uid);
    if (!bucket) {
      bucket = new Set();
      listeners.set(uid, bucket);
    }

    const publish=(value:State)=>setOwned({uid,value});
    bucket.add(publish);

    const known = cache.get(uid);
    if (known) {
      publish(known);
    } else {
      // Uma troca de conta nao pode mostrar os dados anteriores.
      publish({ order: null, loading: true, error: "", at: 0 });
    }

    void load(uid);

    const refresh = (event: Event) => {
      const detail =
        (
          event as CustomEvent<{
            uid?: string;
          }>
        ).detail;

      if (
        !detail?.uid ||
        detail.uid === uid
      ) {
        void load(uid, true);
      }
    };

    window.addEventListener(
      "dfl:customer-order-terminal",
      refresh,
    );

    return () => {
      bucket?.delete(publish);

      if (bucket?.size === 0) {
        listeners.delete(uid);
      }

      window.removeEventListener(
        "dfl:customer-order-terminal",
        refresh,
      );
    };
  }, [user?.uid, enabled]);

  return {
    lastOrder: enabled ? state.order : null,
    loading: state.loading,
    error: state.error,
    reload: () =>
      user
        ? load(user.uid, true)
        : Promise.resolve(null),
  };
}
