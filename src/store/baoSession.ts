"use client";
import { create } from "zustand";
import { useCallback } from "react";

/**
 * Memória da conversa do Bão enquanto a página está aberta. O Bão fecha quando o cliente abre um produto;
 * ao voltar, a conversa (perguntas, preferências, resultados) continua de onde parou. Não grava em disco,
 * não vai para servidor e some ao recarregar a página ou ao tocar em "Nova conversa".
 */
type BaoMemory = { values: Record<string, unknown>; set: (key: string, value: unknown) => void; reset: () => void };
export const useBaoMemoryStore = create<BaoMemory>((set) => ({
  values: {},
  set: (key, value) => set((state) => ({ values: { ...state.values, [key]: value } })),
  reset: () => set({ values: {} }),
}));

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
