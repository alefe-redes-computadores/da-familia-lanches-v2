import "server-only";
import { unstable_cache } from "next/cache";
import { adminDb } from "@/lib/integration/server/admin";
import { evaluateStoreStatus, normalizeStoreSettings } from "@/lib/storeSchedule";

/** Situação da loja para o primeiro desenho da vitrine (só exibição; pedido continua validado na hora). */
const readSettings = unstable_cache(async () => {
  const snap = await adminDb.doc("settings/loja").get();
  if (!snap.exists) return null;
  const { mode, timezone, schedule, exceptions, operationalNotice } = normalizeStoreSettings(snap.data());
  return JSON.parse(JSON.stringify({ mode, timezone, schedule, exceptions, operationalNotice: operationalNotice ?? null }));
}, ["dfl-store-status-v1"], { revalidate: 30, tags: ["dfl-store-status"] });

export async function readPublicStoreStatus() {
  const settings = await readSettings();
  if (!settings) return null;
  const { timezone, schedule, exceptions, operationalNotice } = settings;
  return { ...evaluateStoreStatus(normalizeStoreSettings(settings)), confirmed: true, operationalNotice, publicSchedule: { timezone, schedule, exceptions } };
}
