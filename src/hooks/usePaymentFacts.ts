"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { PAYMENT_FACTS_DOC, normalizePaymentFacts, type PaymentFacts } from "@/lib/paymentFacts";

/** Sempre a leitura vigente enquanto a tela está aberta. null = ainda não confirmado: não vira "não informado". */
export function usePaymentFacts(enabled = true): PaymentFacts | null {
  const [value, setValue] = useState<PaymentFacts | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let stop: (() => void) | undefined, active = true;
    void loadFirestore().then(({ fs: { doc, onSnapshot }, db }) => {
      if (!active) return;
      stop = onSnapshot(doc(db, "settings", PAYMENT_FACTS_DOC), { includeMetadataChanges: true },
        (snap) => setValue(snap.metadata.fromCache ? null : normalizePaymentFacts(snap.exists() ? snap.data() : null)),
        () => setValue(null));
    }).catch(() => setValue(null));
    return () => { active = false; stop?.(); };
  }, [enabled]);
  return value;
}
