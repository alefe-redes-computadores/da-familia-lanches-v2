import type { NextRequest } from "next/server";
import { redirectToChannel } from "@/lib/integration/server/channelRedirect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (request: NextRequest) => redirectToChannel(request, "food99-premium");
