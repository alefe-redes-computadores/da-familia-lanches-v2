"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";

type Rate = { nome: string; taxa: number };
/** A mesma tabela de bairros que o checkout lê; só é buscada quando o cliente pergunta pela taxa. */
export function useBaoDistrictRates(asked: boolean) {
  const [state, setState] = useState<{ rates: Rate[]; loading: boolean; failed: boolean }>({ rates: [], loading: true, failed: false });
  useEffect(() => {
    if (!asked) return;
    let alive = true;
    void loadFirestore().then(async ({ fs, db }) => {
      const snap = await fs.getDoc(fs.doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela"));
      const data = snap.data()?.data;
      const rates = Array.isArray(data) ? data.filter((item): item is Rate => typeof item?.nome === "string" && item.nome.trim().length > 0) : [];
      if (alive) setState({ rates, loading: false, failed: false });
    }).catch(() => { if (alive) setState({ rates: [], loading: false, failed: true }); });
    return () => { alive = false; };
  }, [asked]);
  return state;
}
