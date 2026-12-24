"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import { REWARDS_CONFIG_COLLECTION, REWARDS_CONFIG_ID, normalizeRewardsConfig, type RewardsConfig } from "@/lib/rewards";

/** Regra vigente de fidelidade enquanto a tela está aberta. null = ainda não confirmada. */
export function useLoyaltyRule(): RewardsConfig | null {
  const [value, setValue] = useState<RewardsConfig | null>(null);
  useEffect(() => {
    let stop: (() => void) | undefined, active = true;
    void loadFirestore().then(({ fs: { doc, onSnapshot }, db }) => {
      if (!active) return;
      stop = onSnapshot(doc(db, REWARDS_CONFIG_COLLECTION, REWARDS_CONFIG_ID), { includeMetadataChanges: true },
        (snap) => setValue(snap.metadata.fromCache ? null : normalizeRewardsConfig(snap.exists() ? snap.data() : null)),
        () => setValue(null));
    }).catch(() => setValue(null));
    return () => { active = false; stop?.(); };
  }, []);
  return value;
}
