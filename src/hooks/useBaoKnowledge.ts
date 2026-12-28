"use client";
import { useEffect, useState } from "react";
import { loadFirestore } from "@/lib/firestoreClient";
import type { BaoKnowledge } from "@/lib/baoKnowledge";

/** Apelidos e respostas oficiais vigentes; desligar no Admin vale na hora. null = ainda não confirmado. */
export function useBaoKnowledge(enabled = true): BaoKnowledge | null {
  const [value, setValue] = useState<BaoKnowledge | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let stop: (() => void) | undefined, active = true;
    void Promise.all([loadFirestore(), import("@/lib/baoKnowledge")]).then(([{ fs: { doc, onSnapshot }, db }, { BAO_KNOWLEDGE_DOC, normalizeBaoKnowledge }]) => {
      if (!active) return;
      stop = onSnapshot(doc(db, "settings", BAO_KNOWLEDGE_DOC), { includeMetadataChanges: true },
        (snap) => setValue(snap.metadata.fromCache ? null : normalizeBaoKnowledge(snap.exists() ? snap.data() : null)),
        () => setValue(null));
    }).catch(() => setValue(null));
    return () => { active = false; stop?.(); };
  }, [enabled]);
  return value;
}
