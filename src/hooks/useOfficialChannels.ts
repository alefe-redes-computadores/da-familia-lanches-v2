"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { setLiveContact } from "@/lib/businessContact";
import { defaultChannels, normalizeOfficialChannels, type OfficialChannel } from "@/lib/officialChannels";

let cache: { at: number; value: OfficialChannel[] } | null = null;
const TTL = 5 * 60_000;

/** Nunca bloqueia a tela: começa nos padrões publicados e troca quando a configuração do Admin chega. */
export function useOfficialChannels(): OfficialChannel[] {
  const [channels, setChannels] = useState<OfficialChannel[]>(() => (cache && Date.now() - cache.at < TTL ? cache.value : defaultChannels()));
  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL) return;
    let active = true;
    void loadFirestore().then(async ({ fs: { doc, getDoc }, db }) => {
      const snap = await getDoc(doc(db, "settings", "officialChannels"));
      const value = snap.exists() ? normalizeOfficialChannels(snap.data()) : defaultChannels();
      cache = { at: Date.now(), value };
      const url = (id: string) => value.find((c) => c.id === id && c.enabled)?.url ?? "";
      setLiveContact({ whatsappUrl: url("whatsapp"), instagramUrl: url("instagram") });
      if (active) setChannels(value);
    }).catch(() => { /* sem Firestore disponível: mantém os padrões já publicados */ });
    return () => { active = false; };
  }, []);
  return channels;
}
export const invalidateOfficialChannelsCache = () => { cache = null; };
