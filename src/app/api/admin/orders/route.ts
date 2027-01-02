import { NextRequest, NextResponse } from "next/server";
import { withFulfillment } from "@/lib/fulfillment";
import { readHistoryPage } from "@/lib/server/adminHistory";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { FieldPath } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIVE_STATUSES = [
  "Pendente",
  "Em Produção",
  "Agendado",
  "Pronto",
  "Saiu para Entrega",
  "Saiu para entrega",
  "Em rota",
] as const;

const ACTIVE_PAGE_SIZE = 40;
const TERMINAL_STATUS_ALIASES = [
  "Finalizado", "Cancelado", "Concluído", "Concluido",
  "Concluída", "Concluida", "Finalizada", "Canceled", "Cancelled", "Entregue",
] as const;

type Raw = Record<string, unknown>;

function serialize(value: unknown): unknown {
  if (value == null) return value;

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) return value;

  if (Array.isArray(value)) return value.map(serialize);

  if (
    typeof value === "object" &&
    value !== null &&
    "toDate" in value &&
    typeof (value as { toDate?: unknown }).toDate === "function"
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }

  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Raw).map(([key, item]) => [key, serialize(item)]),
    );
  }

  return null;
}

function millis(value: unknown): number {
  if (
    value &&
    typeof value === "object" &&
    "toMillis" in value &&
    typeof (value as { toMillis?: unknown }).toMillis === "function"
  ) {
    try {
      return Number((value as { toMillis: () => number }).toMillis()) || 0;
    } catch {
      return 0;
    }
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function looseStatus(value: unknown) {
  const normalized = String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (normalized.includes("cancel")) return "Cancelado";
  if (normalized.includes("final") || normalized.includes("conclu") || normalized.includes("entregue"))
    return "Finalizado";
  if (normalized.includes("agend")) return "Agendado";
  if (normalized.includes("pend")) return "Pendente";
  if (normalized.includes("produc") || normalized.includes("preparo"))
    return "Em Produção";
  if (normalized.includes("pronto")) return "Pronto";
  if (
    normalized.includes("saiu") ||
    normalized.includes("em rota") ||
    normalized.includes("a caminho")
  ) return "Saiu para Entrega";

  return String(value ?? "");
}

function sortDocs(
  docs: FirebaseFirestore.QueryDocumentSnapshot[],
) {
  return [...docs].sort((a, b) => {
    const ad = a.data();
    const bd = b.data();
    const av =
      millis(ad.statusUpdatedAt) ||
      millis(ad.data) ||
      millis(ad.createdAt);
    const bv =
      millis(bd.statusUpdatedAt) ||
      millis(bd.data) ||
      millis(bd.createdAt);

    return bv - av || b.id.localeCompare(a.id);
  });
}

async function authenticate(request: NextRequest) {
  const bearer =
    request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
      .trim() || "";

  if (!bearer) return null;

  const decoded = await adminAuth.verifyIdToken(bearer, true);
  return (await isAdminReader(decoded)) ? decoded : null;
}

async function readActiveOrders() {
  // Uma consulta por estado, paginada por ID (sem excluir registros sem data).
  // A janela de 40 limita a página, nunca o total da fila.
  const pages = await Promise.all(ACTIVE_STATUSES.map(async (status) => {
    const base = adminDb.collection("Pedidos").where("status", "==", status)
      .orderBy(FieldPath.documentId()).limit(ACTIVE_PAGE_SIZE);
    const docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
    let cursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
    for (;;) {
      const snapshot = await (cursor ? base.startAfter(cursor) : base).get();
      docs.push(...snapshot.docs);
      if (snapshot.size < ACTIVE_PAGE_SIZE) return docs;
      cursor = snapshot.docs[snapshot.docs.length - 1];
    }
  }));
  const merged = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  for (const page of pages) for (const doc of page) merged.set(doc.id, doc);
  return sortDocs([...merged.values()])
    .map((doc) => withFulfillment({
      id: doc.id,
      ...(serialize(doc.data()) as Raw),
    }));
}

/* Histórico por cursor: ver src/lib/server/adminHistory.ts. */
async function readHistory(cursorValue: string | null) {
  const page = await readHistoryPage(adminDb.collection("Pedidos"), cursorValue, (status) => ["Finalizado", "Cancelado"].includes(looseStatus(status)));
  return { orders: page.docs.map((doc) => withFulfillment({ id: doc.id, ...(serialize(doc.data()) as Raw) })), cursor: page.cursor, hasMore: page.hasMore, scanned: page.scanned };
}
async function searchHistoryIdentifier(term: string) {
  const clean = term.trim(); if (!clean) return [];
  const merged = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
  const direct = await adminDb.collection("Pedidos").doc(clean).get();
  if (direct.exists && ["Finalizado","Cancelado"].includes(looseStatus(direct.data()?.status)))
    merged.set(direct.id, direct as FirebaseFirestore.QueryDocumentSnapshot);
  const candidates=[...new Set([clean,clean.replace(/\D/g,"")].filter(Boolean))];
  const queries: Promise<FirebaseFirestore.QuerySnapshot>[]=[];
  for(const field of ["userPhone","phone"] as const) for(const phone of candidates)
    queries.push(adminDb.collection("Pedidos").where(field,"==",phone).limit(20).get());
  for(const snap of await Promise.all(queries)) for(const doc of snap.docs)
    if(["Finalizado","Cancelado"].includes(looseStatus(doc.data().status))) merged.set(doc.id,doc);
  return sortDocs([...merged.values()]).slice(0,20).map(doc=>({id:doc.id,...(serialize(doc.data()) as Raw)}));
}

export async function GET(request: NextRequest) {
  try {
    const decoded = await authenticate(request);

    if (!decoded) {
      return NextResponse.json(
        { ok: false, error: "AUTH_REQUIRED" },
        { status: 401 },
      );
    }

    const requestedMode=request.nextUrl.searchParams.get("mode");
    const mode=requestedMode==="history"||requestedMode==="search"?requestedMode:"bootstrap";
    if(mode==="search"){
      const orders=await searchHistoryIdentifier(request.nextUrl.searchParams.get("q")?.trim()||"");
      return NextResponse.json({ok:true,mode:"search",orders,authorityVersion: 13},{headers:{"Cache-Control":"no-store, max-age=0"}});
    }

    if (mode === "history") {
      const cursor =
        request.nextUrl.searchParams.get("cursor")?.trim() || null;

      const page = await readHistory(cursor);

      return NextResponse.json(
        {
          ok: true,
          mode: "history",
          orders: page.orders,
          historyCursor: page.cursor,
          historyHasMore: page.hasMore,
          scanned: page.scanned,
          authorityVersion: 13,
        },
        {
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        },
      );
    }

    const [active, historyPage] = await Promise.all([
      readActiveOrders(),
      readHistory(null),
    ]);

    return NextResponse.json(
      {
        ok: true,
        mode: "bootstrap",
        orders: [...active, ...historyPage.orders],
        activeCount: active.length,
        historyCount: historyPage.orders.length,
        historyCursor: historyPage.cursor,
        historyHasMore: historyPage.hasMore,
        authorityVersion: 13,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("[api/admin/orders]", error);

    return NextResponse.json(
      { ok: false, error: "ADMIN_ORDERS_FAILED" },
      { status: 500 },
    );
  }
}
