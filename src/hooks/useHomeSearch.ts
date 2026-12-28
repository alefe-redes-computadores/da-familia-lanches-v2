"use client";
import { useEffect, useState } from "react";

export type HomeSearchEngine = typeof import("@/lib/homeSearch");
let loaded: HomeSearchEngine | null = null;

/** Baixa o motor de busca no primeiro foco ou texto. Sem rede, a vitrine filtra pelo nome e tenta de novo depois. */
export function useHomeSearch(wanted: boolean): HomeSearchEngine | null {
  const [engine, setEngine] = useState<HomeSearchEngine | null>(loaded);
  useEffect(() => {
    if (!wanted || engine) return;
    let active = true;
    void import("@/lib/homeSearch").then((module) => { loaded = module; if (active) setEngine(module); }).catch(() => {});
    return () => { active = false; };
  }, [wanted, engine]);
  return engine;
}
