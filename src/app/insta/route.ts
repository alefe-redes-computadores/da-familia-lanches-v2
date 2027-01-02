import type { NextRequest } from "next/server";
import { redirectToSite } from "@/lib/integration/server/channelRedirect";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const GET = (request: NextRequest) => redirectToSite(request, "insta");
