"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { DEFAULT_STORE_PROFILE, STORE_PROFILE_DOC, normalizeStoreProfile, type StoreProfile } from "@/lib/storeProfile";

let cache: { at: number; value: StoreProfile } | null = null;
const TTL = 5 * 60_000;

/** Nunca bloqueia a tela: começa no que já está publicado e troca quando o cadastro do Admin chega. */
export function useStoreProfile(): StoreProfile {
  const [profile, setProfile] = useState<StoreProfile>(() => (cache && Date.now() - cache.at < TTL ? cache.value : DEFAULT_STORE_PROFILE));
  useEffect(() => {
    if (cache && Date.now() - cache.at < TTL) return;
    let active = true;
    void loadFirestore().then(async ({ fs: { doc, getDoc }, db }) => {
      const snap = await getDoc(doc(db, "settings", STORE_PROFILE_DOC));
      const value = normalizeStoreProfile(snap.exists() ? snap.data() : null);
      cache = { at: Date.now(), value };
      if (active) setProfile(value);
    }).catch(() => { /* sem conexão: mantém o que já está publicado */ });
    return () => { active = false; };
  }, []);
  return profile;
}
export const invalidateStoreProfileCache = () => { cache = null; };
