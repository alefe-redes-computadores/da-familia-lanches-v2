"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clearDraft, draftKey, packDraft, unpackDraft } from "@/lib/adminDraft";

/** `name` nulo = formulário fechado. `base` é o registro como foi aberto; `value`, o que está na tela. */
export function useAdminDraft<T>(name: string | null, value: T | null, base: string) {
  const [found, setFound] = useState<{ name: string; value: T } | null>(null);
  const dirtied = useRef<string | null>(null);
  useEffect(() => {
    if (!name || value === null) { dirtied.current = null; return; }
    const json = JSON.stringify(value);
    try {
      if (json !== base) {
        dirtied.current = name;
        window.localStorage.setItem(draftKey(name), packDraft(base, value, Date.now()));
      } else if (dirtied.current === name) {
        clearDraft(name);
      } else {
        const saved = unpackDraft<T>(window.localStorage.getItem(draftKey(name)), base, Date.now());
        const frame = window.requestAnimationFrame(() => setFound(saved === null ? null : { name, value: saved }));
        return () => window.cancelAnimationFrame(frame);
      }
    } catch { /* sem armazenamento: o formulário segue sem rascunho */ }
  }, [name, value, base]);
  const discard = useCallback(() => { if (name) clearDraft(name); setFound(null); }, [name]);
  // Editou depois de abrir: a oferta antiga sai da frente.
  const untouched = value !== null && JSON.stringify(value) === base;
  return { recoverable: found && found.name === name && untouched ? found.value : null, discard };
}
