import { NextResponse } from "next/server";
import { getPublicCatalogSnapshot } from "@/lib/integration/server/publicCatalogSnapshot";
import { EDGE_TAGS, catalogEdgeSeconds, edgeCacheHeaders } from "@/lib/server/edgeCache";
import { errorCode, finishRouteTrace, startRouteTrace } from "@/lib/server/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const trace = startRouteTrace("public.catalog.request");

  try {
    const payload = await getPublicCatalogSnapshot();
    finishRouteTrace(trace, "ok", {
      cachePolicy: "materialized-transaction-v1",
      generatedAt: payload.generatedAt,
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        ...edgeCacheHeaders(EDGE_TAGS.catalog, catalogEdgeSeconds(payload.generatedAt)),
        "x-dfl-trace-id": trace.id,
        "x-dfl-catalog-version": "authority-v3-atomic-invalidation",
      },
    });
  } catch (error) {
    finishRouteTrace(trace, "error", { errorCode: errorCode(error) });

    return NextResponse.json(
      {
        products: [],
        addons: [],
        categories: [],
        generatedAt: null,
        degraded: true,
      },
      {
        status: 503,
        headers: {
          "Cache-Control": "no-store",
          "x-dfl-trace-id": trace.id,
        },
      },
    );
  }
}
