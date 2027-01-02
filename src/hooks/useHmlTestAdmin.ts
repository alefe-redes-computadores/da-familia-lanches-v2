"use client";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "@/lib/firebase";
import { IS_HML } from "@/lib/buildInfo";
import { HML_ADMINS_COLLECTION, HML_REVOKED_COLLECTION, hmlAdminActive, normalizeAdminEmail } from "@/lib/hmlAdmin";

/** E-mail da conta de teste liberada (só na homologação). `undefined` = ainda conferindo; `null` = não é. Revogação vale na hora. */
export function useHmlTestAdmin(user: User | null, isPermanentAdmin: boolean): string | null | undefined {
  const [state, setState] = useState<{ uid: string; email: string | null } | null>(null);
  const eligible = IS_HML && !isPermanentAdmin && Boolean(user?.emailVerified && user.email && user.providerData.some((p) => p.providerId === "google.com"));
  useEffect(() => {
    if (!eligible || !user?.email) return;
    const uid = user.uid, email = user.email;
    let active: boolean | undefined, blocked: boolean | undefined;
    const apply = () => { if (active !== undefined && blocked !== undefined) setState({ uid, email: active && !blocked ? email : null }); };
    const deny = () => setState({ uid, email: null });
    const stopActive = onSnapshot(doc(db, HML_ADMINS_COLLECTION, normalizeAdminEmail(email)), (snap) => { active = hmlAdminActive(snap.data()); apply(); }, deny);
    const stopBlocked = onSnapshot(doc(db, HML_REVOKED_COLLECTION, uid), (snap) => { blocked = snap.exists(); apply(); }, deny);
    return () => { stopActive(); stopBlocked(); };
  }, [eligible, user]);
  if (!eligible) return null;
  return state && state.uid === user?.uid ? state.email : undefined;
}
