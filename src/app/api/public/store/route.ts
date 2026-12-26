import { NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { channelState, normalizeOfficialChannels, visibleChannels } from "@/lib/officialChannels";
import { PAYMENT_FACTS_DOC, activeFacts, enabledMethods, normalizePaymentFacts } from "@/lib/paymentFacts";
import { normalizeStoreSettings } from "@/lib/storeSchedule";
import { STORE_PROFILE_DOC, normalizeStoreProfile } from "@/lib/storeProfile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fatos públicos da loja para outros sistemas (ex.: Entregas): só leitura, só o que o Site já mostra ao cliente.
 * Lista fechada de campos: e-mails de teste e qualquer outro dado interno nunca saem. Sem cache compartilhado. */
export async function GET() {
  try {
    const [store, profile, channels, payments] = await Promise.all(
      ["loja", STORE_PROFILE_DOC, "officialChannels", PAYMENT_FACTS_DOC].map((id) => adminDb.doc(`settings/${id}`).get()));
    const settings = store.exists ? normalizeStoreSettings(store.data()) : null;
    const facts = normalizePaymentFacts(payments.data());
    return NextResponse.json({
      ok: true,
      schemaVersion: 1,
      // null: não publicado. Quem consome não completa com valor próprio.
      hours: settings ? { mode: settings.mode === "test_open" ? "force_closed" : settings.mode, timezone: settings.timezone, schedule: settings.schedule, exceptions: settings.exceptions } : null,
      profile: profile.exists ? normalizeStoreProfile(profile.data()) : null,
      channels: visibleChannels(normalizeOfficialChannels(channels.data())),
      // Inclui os desativados (sem link): quem consome distingue "desativado" de "não informado".
      channelStates: normalizeOfficialChannels(channels.data()).map(({ id, label, kind }, index, all) => ({ id, label, kind, state: channelState(all[index]) })),
      payments: { methods: enabledMethods(facts), facts: activeFacts(facts).map(({ category, name, status, note }) => ({ category, name, status, note })), deliveryTime: facts.deliveryTime || null },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[public/store] leitura indisponível", error instanceof Error ? error.name : "unknown");
    return NextResponse.json({ ok: false, error: "STORE_UNAVAILABLE" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
