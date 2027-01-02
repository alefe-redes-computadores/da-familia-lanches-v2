import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { IS_HML } from "@/lib/buildInfo";
import { linkStatDay } from "@/lib/commercialLinks";
import { defaultChannels, normalizeOfficialChannels, type ChannelId } from "@/lib/officialChannels";
import { channelCode, channelDestination, entryCode, entryRedirectPath, isPreviewBot, withQuery } from "@/lib/channelRoutes";

/** Mesma autoridade do rodapé e do Bão (settings/officialChannels); se a leitura falhar, valem os links já publicados. */
export async function readOfficialChannels() {
  try {
    const snap = await adminDb.doc("settings/officialChannels").get();
    return snap.exists ? normalizeOfficialChannels(snap.data()) : defaultChannels();
  } catch { return defaultChannels(); }
}

/** Contador anônimo por rota (sem endereço de rede, aparelho ou dado pessoal). Falha em silêncio, sem segurar o cliente. */
export async function countChannelHit(code: string, userAgent: string) {
  if (isPreviewBot(userAgent)) return;
  const write = adminDb.doc(`CampaignLinkStats/${code}`).set({ view: FieldValue.increment(1), days: { [linkStatDay(new Date())]: { view: FieldValue.increment(1) } }, updatedAt: FieldValue.serverTimestamp() }, { merge: true }).then(() => undefined);
  await Promise.race([write, new Promise<void>((done) => setTimeout(done, 1200))]).catch(() => undefined);
}

// Redirecionamento TEMPORÁRIO (302): o destino pode mudar no Admin.
const temporary = (location: string) => new NextResponse(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export async function redirectToSite(request: NextRequest, route: "insta" | "pedir") {
  const { path, origin } = entryRedirectPath(route, request.nextUrl.searchParams);
  await countChannelHit(entryCode(origin), request.headers.get("user-agent") || "");
  return temporary(path);
}

export async function redirectToChannel(request: NextRequest, id: ChannelId) {
  const target = channelDestination(await readOfficialChannels(), id);
  // Pausado, desativado ou sem link: explica na página do canal em vez de mandar para um destino errado.
  if (target.url === null || IS_HML) return temporary(`/ir/${id}`);
  await countChannelHit(channelCode(target.id), request.headers.get("user-agent") || "");
  return temporary(withQuery(target.url, request.nextUrl.searchParams));
}
