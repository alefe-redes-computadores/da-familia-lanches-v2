"use client";
import { useEffect, useMemo, useState } from "react";
import { useShopStatus } from "@/hooks/useShopStatus";
import { loadFirestore } from "@/lib/firestoreClient";
import { setLiveContact } from "@/lib/businessContact";
import { channelsForStoreMode, defaultChannels, normalizeOfficialChannels, type OfficialChannel } from "@/lib/officialChannels";

let cache: OfficialChannel[] | null = null;
let stop: (() => void) | null = null;
const listeners = new Set<(value: OfficialChannel[]) => void>();

const publish = (value: OfficialChannel[]) => {
  cache = value;
  const url = (id: string) => value.find((c) => c.id === id && c.enabled)?.url ?? "";
  setLiveContact({ whatsappUrl: url("whatsapp"), instagramUrl: url("instagram") });
  listeners.forEach((listener) => listener(value));
};

/** Uma única escuta para o app inteiro: mudança no Admin vale na conversa aberta, sem recarregar. */
function subscribe() {
  if (stop) return;
  stop = () => {};
  void loadFirestore().then(({ fs: { doc, onSnapshot }, db }) => {
    stop = onSnapshot(doc(db, "settings", "officialChannels"), (snap) => publish(snap.exists() ? normalizeOfficialChannels(snap.data()) : defaultChannels()), () => { stop = null; });
  }).catch(() => { stop = null; /* sem Firestore: mantém os padrões já publicados */ });
}

/** Nunca bloqueia a tela: começa nos padrões publicados e troca quando a configuração do Admin chega. */
/** `everything`: só o Admin, que precisa ver todos os canais cadastrados em qualquer modo. */
export function useOfficialChannels(everything = false): OfficialChannel[] {
  const [channels, setChannels] = useState<OfficialChannel[]>(() => cache ?? defaultChannels());
  useEffect(() => {
    listeners.add(setChannels);
    if (cache) setChannels(cache);
    subscribe();
    return () => { listeners.delete(setChannels); };
  }, []);
  // Uma autoridade só: rodapé, Bão e avisos seguem o modo atual da loja.
  const { mode } = useShopStatus();
  return useMemo(() => everything ? channels : channelsForStoreMode(channels, mode), [everything, channels, mode]);
}
/** A escuta já traz a versão nova; mantido para quem salva no Admin. */
export const invalidateOfficialChannelsCache = () => {};
