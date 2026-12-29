import "server-only";
import { adminDb } from "@/lib/integration/server/admin";
import {
  CATALOG_ADDONS_COLLECTION,
  CATALOG_PRODUCTS_COLLECTION,
} from "@/lib/catalog";
import { CATALOG_CATEGORIES_COLLECTION } from "@/lib/catalogCategories";
import {
  errorCode,
  finishRouteTrace,
  startRouteTrace,
} from "@/lib/server/observability";

const SNAPSHOT_COLLECTION = "public_materialized";
const SNAPSHOT_DOCUMENT = "catalog_v1";
const SNAPSHOT_MAX_AGE_MS = 60 * 60 * 1000;
// SEO (robots/metadata) tolerates a snapshot that Next served from its own
// cache: the materialized doc can already be up to 1h old when the cache entry
// is filled, and the entry lives up to REVALIDATE_SECONDS more. Beyond this
// bound the snapshot is still treated as unverified (noindex + static fallback).
export const SEO_SNAPSHOT_MAX_AGE_MS = 2 * 60 * 60 * 1000;

export type CatalogSnapshot = {
  products: Array<{ id: string; data: FirebaseFirestore.DocumentData }>;
  addons: Array<{ id: string; data: FirebaseFirestore.DocumentData }>;
  categories: Array<{ id: string; data: FirebaseFirestore.DocumentData }>;
  generatedAt: string;
};

export function isFreshCatalogSnapshot(value: unknown, maxAgeMs: number = SNAPSHOT_MAX_AGE_MS): value is CatalogSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<CatalogSnapshot>;
  if (
    !Array.isArray(snapshot.products) ||
    !Array.isArray(snapshot.addons) ||
    !Array.isArray(snapshot.categories) ||
    typeof snapshot.generatedAt !== "string"
  ) {
    return false;
  }

  const generatedAt = Date.parse(snapshot.generatedAt);
  const age = Date.now() - generatedAt;
  return Number.isFinite(generatedAt) && age >= 0 && age < maxAgeMs;
}

async function rebuildCatalogSnapshot(): Promise<CatalogSnapshot> {
  const trace=startRouteTrace("public.catalog.firestore_rebuild");
  const ref=adminDb.collection(SNAPSHOT_COLLECTION).doc(SNAPSHOT_DOCUMENT);
  // Query reads and materialization share one transaction. A catalog mutation
  // deletes this very document in its own atomic commit; stale rebuilds retry.
  const payload=await adminDb.runTransaction(async tx=>{
    const existing=await tx.get(ref);
    if(isFreshCatalogSnapshot(existing.data()))return existing.data() as CatalogSnapshot;
    const [products,addons,categories]=await Promise.all([
      tx.get(adminDb.collection(CATALOG_PRODUCTS_COLLECTION)),
      tx.get(adminDb.collection(CATALOG_ADDONS_COLLECTION)),
      tx.get(adminDb.collection(CATALOG_CATEGORIES_COLLECTION)),
    ]);
    const value:CatalogSnapshot={
      products:products.docs.map(doc=>({id:doc.id,data:doc.data()})),
      addons:addons.docs.map(doc=>({id:doc.id,data:doc.data()})),
      categories:categories.docs.map(doc=>({id:doc.id,data:doc.data()})),
      generatedAt:new Date().toISOString(),
    };
    tx.set(ref,value,{merge:false});
    return value;
  });
  finishRouteTrace(trace,"ok",{firestoreDocuments:payload.products.length+payload.addons.length+payload.categories.length,materialized:true});
  return payload;
}

async function readCatalog(): Promise<CatalogSnapshot> {
  const trace = startRouteTrace("public.catalog.refresh");

  try {
    const materialized = await adminDb
      .collection(SNAPSHOT_COLLECTION)
      .doc(SNAPSHOT_DOCUMENT)
      .get();

    const data = materialized.exists ? materialized.data() : null;

    if (isFreshCatalogSnapshot(data)) {
      finishRouteTrace(trace, "ok", {
        firestoreDocuments: 1,
        source: "materialized",
        ageMs: Date.now() - Date.parse(data.generatedAt),
      });
      return data;
    }

    finishRouteTrace(trace, "ok", {
      firestoreDocuments: 1,
      source: materialized.exists ? "materialized_stale" : "materialized_missing",
    });
  } catch (error) {
    finishRouteTrace(trace, "error", {
      errorCode: errorCode(error),
      source: "materialized_read",
    });
  }

  return rebuildCatalogSnapshot();
}

// One in-flight refresh per runtime; the existing shared materialization
// remains authoritative across requests. No independent SEO scan.
let refreshInFlight: Promise<CatalogSnapshot> | null = null;
function readSharedCatalog(): Promise<CatalogSnapshot> {
  if (refreshInFlight) return refreshInFlight;
  const pending = readCatalog();
  refreshInFlight = pending;
  void pending.then(
    () => { if (refreshInFlight === pending) refreshInFlight = null; },
    () => { if (refreshInFlight === pending) refreshInFlight = null; },
  );
  return pending;
}

// Lê sempre a materialização oficial (1 leitura): depois de uma mudança confirmada, nunca serve a cópia anterior.
export async function getPublicCatalogSnapshot():Promise<CatalogSnapshot>{
  return readSharedCatalog();
}
