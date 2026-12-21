"use client";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { defaultChannels, normalizeOfficialChannels, type OfficialChannel } from "@/lib/officialChannels";

let cache: { at: number; value: OfficialChannel[] } | null = null;
const TTL = 5 * 60_000;

/** Nunca bloqueia a tela: começa nos padrões publicados e troca quando a configuração do Admin chega. */
export function useOfficialChannels(): OfficialChannel[] {
  const [channels, setChannels] = useState<OfficialChannel[]>(() => (cache && Date.now() - cache.at < TTL ? cache.value : defaultChannels()));
  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL) return;
    let active = true;
    let request: Promise<unknown>;
    try { request = getDoc(doc(db, "settings", "officialChannels")); } catch { return; } // sem Firestore disponível: mantém os padrões
    void request.then((raw) => {
      const snap = raw as Awaited<ReturnType<typeof getDoc>>;
      const value = snap.exists() ? normalizeOfficialChannels(snap.data()) : defaultChannels();
      cache = { at: Date.now(), value };
      if (active) setChannels(value);
    }).catch(() => { /* mantém os padrões já publicados */ });
    return () => { active = false; };
  }, []);
  return channels;
}
export const invalidateOfficialChannelsCache = () => { cache = null; };
