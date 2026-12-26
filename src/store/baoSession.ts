"use client";
import { create } from "zustand";
import { useCallback } from "react";
import { useAuthStore } from "@/store/auth.store";
import { restoreBaoSession, serializeBaoSession } from "@/lib/baoSessionStorage";

/**
 * Memória da conversa do Bão. O Bão fecha quando o cliente abre um produto; ao voltar, a conversa continua de onde parou,
 * inclusive ao voltar ao site depois: 2 h para visitante, 24 h para quem está na conta. Fica só no aparelho.
 * A conversa pertence a quem a fez: sair ou trocar de conta apaga tudo. Preços e estados são relidos do cardápio ao mostrar.
 */
type BaoMemory = { values: Record<string, unknown>; set: (key: string, value: unknown) => void; reset: () => void };
export const useBaoMemoryStore = create<BaoMemory>((set) => ({
  values: {},
  set: (key, value) => set((state) => ({ values: { ...state.values, [key]: value } })),
  reset: () => set({ values: {} }),
}));

const KEY = "dfl:bao-conversa:v1";
const OFF_KEY = "dfl:bao-conversa:nao-guardar";
const SIMULATION_KEY = "dfl:bao-simulacao:v1";
/** A última simulação fica guardada à parte (mais dias que a conversa), só se o cliente guarda a conversa. */
export function readBaoSimulationRaw(): string | null { try { return baoKeepsHistory() ? window.localStorage.getItem(SIMULATION_KEY) : null; } catch { return null; } }
export function writeBaoSimulationRaw(raw: string | null): void {
  try { if (raw && baoKeepsHistory()) window.localStorage.setItem(SIMULATION_KEY, raw); else window.localStorage.removeItem(SIMULATION_KEY); } catch { /* sem armazenamento */ }
}
/** Escolha do cliente neste aparelho: guardar a conversa (padrão) ou esquecê-la ao fechar a página. */
export function baoKeepsHistory(): boolean { try { return window.localStorage.getItem(OFF_KEY) !== "1"; } catch { return false; } }
export function setBaoKeepsHistory(keep: boolean): void {
  try {
    if (keep) window.localStorage.removeItem(OFF_KEY);
    else { window.localStorage.setItem(OFF_KEY, "1"); window.localStorage.removeItem(KEY); window.localStorage.removeItem(SIMULATION_KEY); }
  } catch { /* sem armazenamento: nada fica guardado de qualquer forma */ }
}

if (typeof window !== "undefined") {
  let owner: string | null = null; // null = ainda não sabemos quem é
  const settle = (uid: string | null) => {
    const next = uid ?? "guest";
    if (next === owner) return;
    if (owner === null) {
      let raw: string | null = null;
      try { raw = baoKeepsHistory() ? window.localStorage.getItem(KEY) : null; } catch { /* sem armazenamento: só a memória da página */ }
      const restored = restoreBaoSession(raw, next, Date.now());
      if (restored) useBaoMemoryStore.setState((state) => ({ values: { ...restored, ...state.values } }));
      else if (raw) { try { window.localStorage.removeItem(KEY); } catch { /* idem */ } }
    } else if (owner !== "guest") {
      // Quem entra depois de conversar como visitante continua; sair ou trocar de conta não leva nada.
      useBaoMemoryStore.getState().reset();
      try { window.localStorage.removeItem(KEY); window.localStorage.removeItem(SIMULATION_KEY); } catch { /* idem */ }
    }
    owner = next;
  };
  const check = (state: ReturnType<typeof useAuthStore.getState>) => { if (!state.loading) settle(state.currentUser?.uid ?? null); };
  useAuthStore.subscribe(check);
  check(useAuthStore.getState());
  useBaoMemoryStore.subscribe((state) => {
    if (owner === null) return;
    try {
      const raw = baoKeepsHistory() ? serializeBaoSession(state.values, owner, Date.now()) : null;
      if (raw) window.localStorage.setItem(KEY, raw); else window.localStorage.removeItem(KEY);
    } catch { /* cota ou modo privado: a conversa fica só na página */ }
  });
}

export function useBaoMemory<T>(key: string, initial: T): [T, (next: T | ((current: T) => T)) => void] {
  const stored = useBaoMemoryStore((state) => state.values[key]);
  const value = (stored === undefined ? initial : stored) as T;
  const setValue = useCallback((next: T | ((current: T) => T)) => {
    const current = (useBaoMemoryStore.getState().values[key] ?? initial) as T;
    useBaoMemoryStore.getState().set(key, typeof next === "function" ? (next as (c: T) => T)(current) : next);
  // `initial` é só o valor de partida; a chave é a identidade.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, setValue];
}
