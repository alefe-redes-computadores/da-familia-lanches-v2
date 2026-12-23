"use client";
import { create } from "zustand";
import { useCallback } from "react";
import { useAuthStore } from "@/store/auth.store";
import { restoreBaoSession, serializeBaoSession } from "@/lib/baoSessionStorage";

/**
 * Memória da conversa do Bão. O Bão fecha quando o cliente abre um produto; ao voltar, a conversa continua de onde parou,
 * inclusive depois de recarregar a página na mesma aba (sessionStorage, por pouco tempo). Não vai para servidor.
 * A conversa pertence a quem a fez: sair ou trocar de conta apaga tudo. Preços e estados são relidos do cardápio ao mostrar.
 */
type BaoMemory = { values: Record<string, unknown>; set: (key: string, value: unknown) => void; reset: () => void };
export const useBaoMemoryStore = create<BaoMemory>((set) => ({
  values: {},
  set: (key, value) => set((state) => ({ values: { ...state.values, [key]: value } })),
  reset: () => set({ values: {} }),
}));

const KEY = "dfl:bao-conversa:v1";

if (typeof window !== "undefined") {
  let owner: string | null = null; // null = ainda não sabemos quem é
  const settle = (uid: string | null) => {
    const next = uid ?? "guest";
    if (next === owner) return;
    if (owner === null) {
      let raw: string | null = null;
      try { raw = window.sessionStorage.getItem(KEY); } catch { /* sem armazenamento: só a memória da página */ }
      const restored = restoreBaoSession(raw, next, Date.now());
      if (restored) useBaoMemoryStore.setState((state) => ({ values: { ...restored, ...state.values } }));
      else if (raw) { try { window.sessionStorage.removeItem(KEY); } catch { /* idem */ } }
    } else if (owner !== "guest") {
      // Quem entra depois de conversar como visitante continua; sair ou trocar de conta não leva nada.
      useBaoMemoryStore.getState().reset();
      try { window.sessionStorage.removeItem(KEY); } catch { /* idem */ }
    }
    owner = next;
  };
  const check = (state: ReturnType<typeof useAuthStore.getState>) => { if (!state.loading) settle(state.currentUser?.uid ?? null); };
  useAuthStore.subscribe(check);
  check(useAuthStore.getState());
  useBaoMemoryStore.subscribe((state) => {
    if (owner === null) return;
    try {
      const raw = serializeBaoSession(state.values, owner, Date.now());
      if (raw) window.sessionStorage.setItem(KEY, raw); else window.sessionStorage.removeItem(KEY);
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
