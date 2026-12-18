import "server-only";
import { unstable_cache } from "next/cache";
import { adminDb } from "./admin";
import { COMMERCIAL_LINKS_DOC, DEFAULT_COMMERCIAL_LINKS, normalizeCommercialLinks, type CommercialLink } from "@/lib/commercialLinks";

const read = unstable_cache(async (): Promise<CommercialLink[]> => {
  const snap = await adminDb.doc(COMMERCIAL_LINKS_DOC).get();
  return snap.exists ? normalizeCommercialLinks(snap.data()?.items) : DEFAULT_COMMERCIAL_LINKS;
}, ["dfl-commercial-links-v1"], { revalidate: 60, tags: ["dfl-commercial-links"] });

export async function readCommercialLinks(): Promise<{ links: CommercialLink[]; degraded: boolean }> {
  try { return { links: await read(), degraded: false }; }
  catch (error) {
    console.error("[commercial-links] read failed", error instanceof Error ? error.name : "UNKNOWN");
    return { links: DEFAULT_COMMERCIAL_LINKS, degraded: true };
  }
}
