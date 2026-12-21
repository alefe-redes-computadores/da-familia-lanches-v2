import { sanitizeCampaignOrigin } from "@/lib/commercialLinks";
import { isPromotionalProduct, needsServerCheck, parseCouponRules, quoteCoupon } from "@/lib/couponPolicy";
import { recordCustomerEmail,sendCustomerOrderEmail } from "@/lib/customerEmail/server";
import { after, NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { phoneCanonicalE164BR } from "@/lib/phoneBR";
import { planSitePrintJobs } from "@/lib/printing/printStationPolicy";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/integration/server/admin";
import { sendAdminNewOrderPush } from "@/lib/adminPush/server";
import { products as fallbackProducts, type Product } from "@/data/products";
import { ADDONS as fallbackAddons, type Addon } from "@/data/addons";
import { buildOrderCreatedEvent } from "@/lib/integration/orderEvents";
import { buildOutboxRecord } from "@/lib/integration/contracts";
import { INTEGRATION_COLLECTIONS } from "@/lib/integration/firestore";
import { capacityForTime, normalizeSchedulingConfig, scheduleSlotId } from "@/lib/schedulingConfig";
import { normalizeStoreSettings, evaluateStoreStatus, canPlaceImmediateTestOrder } from "@/lib/storeSchedule";
import { isScheduledValueAllowed } from "@/lib/orderSchedulePolicy";
import { addonPolicy, validAddonSelection } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration, inspectProductSelections } from "@/lib/catalogModifierGroups";
import { normalizeCommercialSettings, freeDeliveryThreshold } from "@/lib/commercialSettings";
import { inspectDistrict, matchDeliveryRate } from "@/lib/addressIntelligence";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { drainIntegrationOutboxEvent } from "@/lib/integration/server/relay";
import { errorCode,finishRouteTrace,startRouteTrace } from "@/lib/server/observability";
import { ADDON_QUANTITY_CONTRACT_VERSION, addonQuantityEnabled, addonUnitsHaveRepeats, groupAddonUnits } from "@/lib/addonQuantity";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Raw = Record<string, unknown>;
type CartLine = { id: string; quantity: number; selectedAddons: Array<{ id: string }>; observation: string; upsellSourceId?: string };
const MAX_BODY = 180_000;
const cents = (value: number) => Math.round(value * 100);
const text = (value: unknown, max = 300) => String(value ?? "").trim().slice(0, max);
const object = (value: unknown): Raw => value && typeof value === "object" && !Array.isArray(value) ? value as Raw : {};
const finiteMoney = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const bool = (value: unknown, fallback = true) => typeof value === "boolean" ? value : fallback;
const timestampMillis = (value: unknown) => {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === "object" && "toMillis" in value && typeof (value as {toMillis?: unknown}).toMillis === "function") {
    return Number((value as {toMillis: () => number}).toMillis());
  }
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : null;
};
function fail(error: string, status = 400) {
  return NextResponse.json({ ok: false, error }, { status });
}

// DFL-INCIDENT-20261025: Firestore nao permite undefined em objetos de itens.
// Preserva null, arrays, valores definidos e instancias especiais (Timestamp etc.).
function stripUndefinedOrderFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripUndefinedOrderFields);
  if (value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(([key, field]) => [key, stripUndefinedOrderFields(field)]));
  }
  return value;
}

function safeOrderFailureKind(error: unknown): string {
  const cause = error instanceof Error ? error.message : "";
  if (/undefined.*(?:firestore|value)|(?:firestore|value).*undefined|cannot use.*undefined/i.test(cause)) return "INVALID_UNDEFINED_FIELD";
  if (/invalid.*(?:document|field|value)|unsupported field value|cannot serialize/i.test(cause)) return "FIRESTORE_SERIALIZATION";
  if (/quota|resource.?exhausted|limit exceeded/i.test(cause)) return "FIRESTORE_QUOTA";
  if (/permission|denied|unauthoriz|credential/i.test(cause)) return "PERMISSION_OR_CREDENTIAL";
  if (/transaction|read after write|aborted|failed precondition|contention/i.test(cause)) return "TRANSACTION";
  if (/timeout|deadline|unavailable|network/i.test(cause)) return "BACKEND_CONNECTIVITY";
  if (/document.*size|too large/i.test(cause)) return "DOCUMENT_LIMIT";
  return "UNCLASSIFIED_SERVER_EXCEPTION";
}

function remoteProduct(id: string, raw: Raw, fallback?: Product): Product | null {
  const price = finiteMoney(raw.price ?? raw.preco ?? fallback?.price);
  const name = text(raw.name ?? raw.nome ?? fallback?.name, 120);
  const description = text(raw.description ?? raw.descricao ?? fallback?.description, 800);
  const image = text(raw.image ?? raw.imagem ?? fallback?.image, 500);
  const category = text(raw.category ?? raw.categoria ?? fallback?.category, 80);
  if (!id || !name || price === null || !category) return null;
  const ids = raw.addonIds ?? raw.adicionaisIds;
  const addonIds = Array.isArray(ids) ? ids.map((v) => text(v, 100)).filter(Boolean) : fallback?.addonIds;
  const upsellProductId=text(raw.upsellProductId ?? raw.upsellProdutoId ?? fallback?.upsellProductId,120)||undefined;
  const upsellUnitPrice=finiteMoney(raw.upsellUnitPrice ?? raw.precoUpsell ?? fallback?.upsellUnitPrice);
  const detailsTitle=text(raw.detailsTitle ?? fallback?.detailsTitle,180)||undefined;
  const detailRaw=raw.detailsItems; const detailsItems=Array.isArray(detailRaw)?detailRaw.map(v=>text(v,180)).filter(Boolean):fallback?.detailsItems;
  const bundleRaw=raw.bundleItems ?? raw.itensCombo; const bundleItems=Array.isArray(bundleRaw)?bundleRaw.flatMap(v=>{const x=object(v),productId=text(x.productId??x.id,120);return productId?[{productId,quantity:Math.max(1,Math.trunc(Number(x.quantity??x.qtd)||1)),...(text(x.note,180)?{note:text(x.note,180)}:{})}]:[]}):fallback?.bundleItems;
  const includedExtras=text(raw.includedExtras ?? fallback?.includedExtras,600)||undefined;
  return { ...(fallback ?? { id, name, description, image, category, price, disponivel: true }), id, name, description, image, category, price,
    disponivel: bool(raw.disponivel ?? raw.available, fallback?.disponivel ?? true), ...(addonIds ? { addonIds } : {}),
    minAddonSelections: raw.minAddonSelections == null ? fallback?.minAddonSelections : Number(raw.minAddonSelections),
    maxAddonSelections: raw.maxAddonSelections == null ? fallback?.maxAddonSelections : Number(raw.maxAddonSelections),
    addonGroups: (raw.addonGroups === undefined ? fallback?.addonGroups : raw.addonGroups) as Product["addonGroups"],
    ...(detailsTitle?{detailsTitle}:{}), ...(detailsItems?{detailsItems}:{}), ...(bundleItems?{bundleItems}:{}), ...(includedExtras?{includedExtras}:{}), ...(upsellProductId?{upsellProductId}:{}), ...(upsellUnitPrice!==null?{upsellUnitPrice}:{}) };
}
function remoteAddon(id: string, raw: Raw, fallback?: Addon): Addon | null {
  const price = finiteMoney(raw.price ?? raw.preco ?? fallback?.price);
  const name = text(raw.name ?? raw.nome ?? fallback?.name, 120);
  if (!id || !name || price === null) return null;
  return { id, name, price, disponivel: bool(raw.disponivel ?? raw.available, fallback?.disponivel ?? true) };
}
function parseLines(value: unknown, allowRepeatedAddons = false): CartLine[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 40) throw new Error("CART_INVALID");
  return value.map((entry) => {
    const raw = object(entry); const id = text(raw.id, 120);
    // R237: v2 de personalização por unidade ainda NÃO está homologado.
    // Nunca descartar silenciosamente escolhas por lanche e registrar pedido diferente.
    if (raw.comboUnitPlan !== undefined || raw.unitCustomization !== undefined || raw.comboCustomization !== undefined ||
        raw.comboUnitCartDraft !== undefined || raw.unitPlan !== undefined || raw.unitSelections !== undefined ||
        raw.unitOverrides !== undefined) throw new Error("CART_INVALID");
    const quantity = Math.trunc(Number(raw.quantity));
    const selectedAddons = Array.isArray(raw.selectedAddons) ? raw.selectedAddons.map((v) => ({ id: text(object(v).id, 120) })).filter((v) => v.id) : [];
    if (!id || !Number.isFinite(quantity) || quantity < 1 || quantity > 30 || selectedAddons.length > 20) throw new Error("CART_INVALID");
    // addon-quantity v1: repetição = unidades; só aceita com a flag ON (caso contrário ADDON_DUPLICATE, como antes).
    if (!allowRepeatedAddons && new Set(selectedAddons.map((v) => v.id)).size !== selectedAddons.length) throw new Error("ADDON_DUPLICATE");
    const upsellSourceId=text(raw.upsellSourceId,120)||undefined;
    return { id, quantity, selectedAddons, observation:text(raw.observation,300), ...(upsellSourceId?{upsellSourceId}:{}) };
  });
}
function discountAmount(type: string, value: number, subtotal: number) {
  return Math.min(subtotal, Math.max(0, type === "percent" ? subtotal * value / 100 : value));
}

/** Cupom que precisa gravar uso no mesmo commit do pedido (limites / primeira compra). */
type CouponUsageWrite = { couponRef: FirebaseFirestore.DocumentReference; markerRef: FirebaseFirestore.DocumentReference | null; code: string; snapshot: Raw };

export async function POST(request: NextRequest) {
  const trace=startRouteTrace("orders.create");
  try {
    const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
    const decoded = bearer ? await adminAuth.verifyIdToken(bearer, true) : null;
    const rawText = await request.text();
    if (!rawText || rawText.length > MAX_BODY) return fail("PAYLOAD_INVALID", 413);
    const body = object(JSON.parse(rawText));
    const incoming = object(body.order);
    const lines = parseLines(incoming.itens, addonQuantityEnabled(process.env));
    const clientRequestId = text(incoming.clientRequestId, 80);

    if (!/^[A-Za-z0-9_-]{16,80}$/.test(clientRequestId)) {
      throw new Error("IDEMPOTENCY_REQUIRED");
    }

    const actorId=decoded?.uid || `guest_${createHash("sha256").update(clientRequestId).digest("hex").slice(0,24)}`;
    const customerMode=decoded ? "google" : "guest";
    const deterministicId =
      "site_" +
      createHash("sha256")
        .update(actorId + ":" + clientRequestId)
        .digest("hex")
        .slice(0, 40);

    const requestFingerprint =
      createHash("sha256")
        .update(
          JSON.stringify({
            userId: actorId,
            clientRequestId,
            lines,
            tipoEntrega:
              incoming.tipoEntrega === "pickup"
                ? "pickup"
                : "delivery",
            endereco: text(
              incoming.endereco,
              600,
            ),
            metodoPagamento: text(
              incoming.metodoPagamento,
              30,
            ),
            scheduledFor: text(
              incoming.scheduledFor,
              80,
            ),
            subtotal: Number(
              incoming.subtotal,
            ),
            taxaEntrega: Number(
              incoming.taxaEntrega,
            ),
            desconto: Number(
              incoming.desconto ?? 0,
            ),
            total: Number(
              incoming.total,
            ),
          }),
        )
        .digest("hex");

    const orderRef = adminDb
      .collection("Pedidos")
      .doc(deterministicId);

    const occurredAt = new Date().toISOString();

    const result = await adminDb.runTransaction(async (tx) => {
      const existingOrder = await tx.get(orderRef);

      if (existingOrder.exists) {
        const existing = existingOrder.data() as Raw;

        if (
          text(existing.userId, 160) !== actorId ||
          text(existing.clientRequestId, 80) !== clientRequestId ||
          text(
            existing.requestFingerprint,
            100,
          ) !== requestFingerprint
        ) {
          throw new Error(
            "IDEMPOTENCY_CONFLICT",
          );
        }

        return {
          id: orderRef.id,
          eventId: null,
          reused: true,
          adminPush: null,
          emailRequested: false,
        };
      }
      // SALES-GATE-R2: autoridade final da abertura pertence ao servidor.
      // Esta leitura faz parte da mesma transaction; sem liberar pedido por cache do cliente.
      // A recuperacao idempotente acima deve continuar ANTES dessa checagem:
      // um pedido ja gravado pode ser recuperado mesmo depois que a loja fecha.
      const storeSnap = await tx.get(adminDb.doc("settings/loja"));
      const authoritativeStore = normalizeStoreSettings(storeSnap.exists ? storeSnap.data() : {});
      // Preserve idempotent recovery above; reject new orders before any commercial writes.
      if (authoritativeStore.mode === "test_open" && (incoming.isAgendamento === true || !canPlaceImmediateTestOrder(authoritativeStore, decoded?.email))) throw new Error("STORE_MAINTENANCE");
      if (authoritativeStore.mode === "platforms_pickup_only" && incoming.tipoEntrega !== "pickup") throw new Error("STORE_PICKUP_ONLY");
      const mayOrderImmediately = evaluateStoreStatus(authoritativeStore).isOpen ||
        canPlaceImmediateTestOrder(authoritativeStore, decoded?.email);
      if (incoming.isAgendamento !== true && !mayOrderImmediately) {
        throw new Error("SCHEDULE_REQUIRED");
      }
      const productFallback = new Map(fallbackProducts.map((p) => [p.id, p]));
      const addonFallback = new Map(fallbackAddons.map((a) => [a.id, a]));
      const productIds = [...new Set(lines.flatMap(line=>[line.id,line.upsellSourceId].filter(Boolean) as string[]))];
      const addonIds = [...new Set(lines.flatMap((line) => line.selectedAddons.map((a) => a.id)))];
      const productSnaps = await Promise.all(productIds.map((id) => tx.get(adminDb.collection("CatalogoProdutos").doc(id))));
      const addonSnaps = await Promise.all(addonIds.map((id) => tx.get(adminDb.collection("CatalogoAdicionais").doc(id))));
      const remoteProducts = new Map(productSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() as Raw]));
      const remoteAddons = new Map(addonSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() as Raw]));

      const canonicalItems = lines.map((line) => {
        const fallback = productFallback.get(line.id);
        const remote = remoteProducts.get(line.id);
        const product = remote ? remoteProduct(line.id, remote, fallback) : fallback;
        if (!product || product.disponivel === false) throw new Error("PRODUCT_UNAVAILABLE");
        if (!addonPolicy(product).valid) throw new Error("ADDON_POLICY_INVALID");
        if (!validAddonSelection(product,line.selectedAddons.length)) throw new Error("ADDON_SELECTION_INVALID");
        if (!productGroupConfiguration(product).valid) throw new Error("ADDON_GROUP_INVALID");
        if (!inspectProductSelections(product,line.selectedAddons.map(item=>item.id),{allowRepeat:addonQuantityEnabled(process.env)}).valid) throw new Error("ADDON_GROUP_SELECTION_INVALID");
        const allowed = product.category === "bebidas" ? new Set<string>() : product.addonIds ? new Set(product.addonIds) : null;
        const selectedAddons = line.selectedAddons.map(({ id }) => {
          const base = addonFallback.get(id); const remoteRaw = remoteAddons.get(id);
          const addon = remoteRaw ? remoteAddon(id, remoteRaw, base) : base;
          if (!addon || addon.disponivel === false || (allowed && !allowed.has(id))) throw new Error("ADDON_UNAVAILABLE");
          return { id: addon.id, name: addon.name, price: addon.price };
        });
        let basePrice=product.price;
        if(line.upsellSourceId){
          if(selectedAddons.length) throw new Error("UPSELL_INVALID");
          const sf=productFallback.get(line.upsellSourceId), sr=remoteProducts.get(line.upsellSourceId);
          const source=sr?remoteProduct(line.upsellSourceId,sr,sf):sf;
          const sourceQty=lines.filter(x=>x.id===line.upsellSourceId&&!x.upsellSourceId).reduce((n,x)=>n+x.quantity,0);
          const usedQty=lines.filter(x=>x.id===line.id&&x.upsellSourceId===line.upsellSourceId).reduce((n,x)=>n+x.quantity,0);
          if(!source||source.disponivel===false||source.upsellProductId!==product.id||source.upsellUnitPrice==null||source.upsellUnitPrice<0||source.upsellUnitPrice>=product.price||sourceQty<1||usedQty>sourceQty) throw new Error("UPSELL_CHANGED");
          basePrice=source.upsellUnitPrice;
        }
        const unitPrice =
          basePrice +
          selectedAddons.reduce(
            (sum, addon) => sum + addon.price,
            0,
          );

        const pricingSnapshot = line.upsellSourceId
          ? {
              type: "upsell",
              catalogUnitPrice: product.price,
              chargedBasePrice: basePrice,
              upsellSourceId: line.upsellSourceId,
            }
          : {
              type: "catalog",
              catalogUnitPrice: product.price,
              chargedBasePrice: basePrice,
              upsellSourceId: null,
            };

        const commercialKey = line.upsellSourceId
          ? `upsell:${line.upsellSourceId}`
          : "regular";

        return {
          ...product,
          price: unitPrice,
          quantity: line.quantity,
          selectedAddons,
          ...(addonUnitsHaveRepeats(selectedAddons) ? { addonSelections: groupAddonUnits(selectedAddons), addonContractVersion: ADDON_QUANTITY_CONTRACT_VERSION } : {}),
          observation: line.observation,
          pricingSnapshot,
          ...(line.upsellSourceId
            ? { upsellSourceId: line.upsellSourceId }
            : {}),
          cartId:
            `${product.id}|` +
            `${selectedAddons.map((a) => a.id).sort().join("-")}|` +
            `${line.observation}|${commercialKey}`,
        };
      });
      const subtotal = canonicalItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
      if (cents(subtotal) !== cents(Number(body.subtotal)) || cents(subtotal) !== cents(Number(incoming.subtotal))) throw new Error("PRICE_CHANGED");

      const deliveryMode: "pickup" | "delivery" = incoming.tipoEntrega === "pickup" ? "pickup" : "delivery";
      const delivery = object(incoming.deliverySnapshot);
      const district = text(delivery.district, 120);
      if (deliveryMode === "delivery" && !inspectDistrict(district).valid) throw new Error("ADDRESS_INVALID");
      const [ratesSnap, deliverySettingsSnap, commercialSnap] = await Promise.all([
        tx.get(adminDb.doc("TaxasDeEntrega/bairros/lista/tabela")), tx.get(adminDb.doc("settings/delivery")), tx.get(adminDb.doc("settings/commercial")),
      ]);
      let fee = 0;
      if (deliveryMode === "delivery") {
        const configured = Number(deliverySettingsSnap.data()?.defaultFee);
        fee = Number.isFinite(configured) && configured >= 0 ? configured : 6;
        const rates = Array.isArray(ratesSnap.data()?.data) ? ratesSnap.data()!.data as Array<Raw> : [];
        if (!inspectDistrict(district, rates.map(rate=>String(rate.nome ?? ""))).valid) throw new Error("ADDRESS_INVALID");
        const found = matchDeliveryRate(district, rates);
        const selected = Number(found?.taxa);
        if (found && Number.isFinite(selected) && selected >= 0) fee = selected;
        const settings = normalizeCommercialSettings(commercialSnap.exists ? commercialSnap.data() as Raw : undefined);
        const threshold = freeDeliveryThreshold(settings, district);
        if (threshold !== null && subtotal >= threshold) fee = 0;
      }
      if (cents(fee) !== cents(Number(incoming.taxaEntrega))) throw new Error("DELIVERY_CHANGED");

      const discountInput = object(body.discount);
      const code = text(discountInput.code, 80).toUpperCase();
      const rewardId = text(discountInput.rewardId, 160);
      let discount = 0;
      let rewardRef: FirebaseFirestore.DocumentReference | null = null;
      let couponUsage: CouponUsageWrite | null = null;
      let couponSnapshot: Raw | null = null;
      if (rewardId) {
        if (!decoded) throw new Error("REWARD_AUTH_REQUIRED");
        rewardRef = adminDb.doc(`Usuarios/${decoded.uid}/RecompensasRecebidas/${rewardId}`);
        const snap = await tx.get(rewardRef); if (!snap.exists) throw new Error("REWARD_NOT_FOUND");
        const reward = snap.data() as Raw;
        if (text(reward.code).toUpperCase() !== code || reward.used === true) throw new Error("REWARD_INVALID");
        const expires = timestampMillis(reward.expiresAt); if (expires && expires < Date.now()) throw new Error("REWARD_EXPIRED");
        const minOrder = Math.max(0, Number(reward.minOrder) || 0); if (subtotal < minOrder) throw new Error("REWARD_CHANGED");
        discount = discountAmount(reward.discountType === "percent" ? "percent" : "fixed", Math.max(0, Number(reward.discountValue) || 0), subtotal);
      } else if (code) {
        const snap = await tx.get(adminDb.collection("Cupons").doc(code)); if (!snap.exists) throw new Error("COUPON_NOT_FOUND");
        const couponRaw = snap.data() as Raw; const now = Date.now();
        // Autoridade única (couponPolicy): elegibilidade, primeira compra, limites e itens elegíveis decididos AQUI, na transação.
        const rules = parseCouponRules(code, couponRaw, v => timestampMillis(v) ?? null);
        const lines = canonicalItems.map(item => ({
          productId: String(item.id), category: String(item.category ?? ""), unitPrice: item.price, quantity: item.quantity,
          promotional: isPromotionalProduct({ price: item.pricingSnapshot.catalogUnitPrice, oldPrice: (item as { oldPrice?: number }).oldPrice, category: String(item.category ?? "") }, item.pricingSnapshot.type === "upsell"),
        }));
        let priorOrders = 0, usesByCustomer = 0;
        const markerRef = decoded && needsServerCheck(rules) ? adminDb.doc(`Usuarios/${decoded.uid}/CupomUsos/${code}`) : null;
        if (decoded && markerRef) {
          const marker = await tx.get(markerRef); usesByCustomer = Math.max(0, Number(marker.data()?.count) || 0);
          if (rules.firstPurchaseOnly) {
            const prior = await tx.get(adminDb.collection("Pedidos").where("userId", "==", decoded.uid).limit(25));
            // Pedidos sintéticos de homologação não contam como compra anterior.
            priorOrders = prior.docs.filter(d => d.data().hmlSynthetic !== true).length;
          }
        }
        const quote = quoteCoupon(rules, lines, subtotal, { loggedIn: Boolean(decoded), priorOrders, couponUsesByCustomer: usesByCustomer, couponUsesTotal: Math.max(0, Number(couponRaw.usos) || 0) }, now);
        if (!quote.ok) throw new Error(({ "login-required": "COUPON_LOGIN_REQUIRED", "not-first-purchase": "COUPON_NOT_FIRST_PURCHASE", "limit-reached": "COUPON_LIMIT", "customer-limit-reached": "COUPON_LIMIT", "no-eligible-items": "COUPON_NO_ELIGIBLE_ITEMS" } as Record<string, string>)[quote.reason] ?? "COUPON_CHANGED");
        discount = quote.discount;
        couponSnapshot = { code, type: rules.type, value: rules.value, eligibleSubtotal: quote.eligible, excludedPromotionalSubtotal: quote.excludedPromotional, excludedOtherSubtotal: quote.excludedOther, discount: quote.discount, policyVersion: 1 };
        if (needsServerCheck(rules)) couponUsage = { couponRef: snap.ref, markerRef, code, snapshot: couponSnapshot };
      }
      if (cents(discount) !== cents(Number(discountInput.expectedDiscount ?? incoming.desconto ?? 0))) throw new Error(code ? "COUPON_CHANGED" : "PRICE_CHANGED");
      const total = Math.max(0, subtotal + fee - discount);
      if (cents(total) !== cents(Number(incoming.total))) throw new Error("PRICE_CHANGED");

      const isScheduled = incoming.isAgendamento === true;
      const scheduledFor = isScheduled ? text(incoming.scheduledFor, 80) : "";
      let slotRef: FirebaseFirestore.DocumentReference | null = null;
      let slotData: Raw | null = null;
      if (isScheduled) {
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00-03:00$/.test(scheduledFor)) throw new Error("SCHEDULE_REQUIRED");
        const configSnap = await tx.get(adminDb.doc("settings/orderScheduling"));
        const config = normalizeSchedulingConfig(configSnap.exists ? configSnap.data() : {});
        const store = authoritativeStore;
        const time = scheduledFor.slice(11, 16);
        if (!isScheduledValueAllowed(scheduledFor, config, store, new Date(), 7)) {
          throw new Error("SCHEDULE_SLOT_DISABLED");
        }
        slotRef = adminDb.collection("schedule_slots").doc(scheduleSlotId(scheduledFor)); const slot = await tx.get(slotRef);
        const reserved = slot.exists ? Math.max(0, Number(slot.data()?.reserved) || 0) : 0; const capacity = capacityForTime(config, time);
        if (reserved >= capacity) throw new Error("SCHEDULE_SLOT_FULL");
        slotData = { scheduledFor, date: scheduledFor.slice(0, 10), time, reserved: reserved + 1, capacity, updatedAt: FieldValue.serverTimestamp() };
      }

      const method = ["pix", "cartao", "dinheiro"].includes(String(incoming.metodoPagamento)) ? String(incoming.metodoPagamento) : "";
      if (!method) throw new Error("PAYMENT_INVALID");
      const phoneE164 = phoneCanonicalE164BR(incoming.userPhone);
      if (!phoneE164) throw new Error("PHONE_INVALID");
      const phone = phoneE164.slice(3);
      const customer = object(incoming.customerSnapshot);
      const canonicalOrder: Raw = {
        userId: actorId,
        clientRequestId,
        requestFingerprint, userName: text(incoming.userName, 120) || text(decoded?.name, 120) || "Cliente", userEmail: decoded?.email || "", userPhone: phone,
        itens: canonicalItems.map(stripUndefinedOrderFields), subtotal, taxaEntrega: fee, desconto: discount, cupom: discount > 0 && code ? code : null, ...(couponSnapshot && discount > 0 ? { couponSnapshot } : {}), rewardId: rewardId || null, total,
        metodoPagamento: method, trocoPara: method === "dinheiro" ? text(incoming.trocoPara, 40) || null : null, observacao: text(incoming.observacao, 300) || null,
        endereco: deliveryMode === "pickup" ? "RETIRADA NO LOCAL" : [
          [text(delivery.street, 180), text(delivery.number, 30)].filter(Boolean).join(", "),
          district ? `- ${district}` : "",
          text(delivery.complement, 180) ? `(${text(delivery.complement, 180)})` : "",
          text(delivery.reference, 240) ? `Ref.: ${text(delivery.reference, 240)}` : "",
        ].filter(Boolean).join(" ").slice(0, 600), tipoEntrega: deliveryMode,
        data: FieldValue.serverTimestamp(),
        status: isScheduled ? "Agendado" : "Pendente",
        isAgendamento: isScheduled,
        pricingIntegrityVersion: 1,
        scheduledFor: isScheduled ? scheduledFor : null, scheduledLabel: isScheduled ? text(incoming.scheduledLabel, 100) : null,
        scheduleWindowMinutes: isScheduled ? 30 : null, sourceSystem: "dfl_site", orderSchemaVersion: 3,
        customerMode,
        checkoutChannel: "site",
        handoffChannel: decoded ? null : "whatsapp",
        recoveredCheckout: incoming.recoveredCheckout === true,
        campaignOrigin: sanitizeCampaignOrigin(incoming.campaignOrigin),
        // R12: somente aceitação EXPLICITA no pedido; timestamp do servidor.
        orderEmailRequested: Boolean(decoded?.email_verified===true&&decoded.email&&(incoming.orderEmailRequested===undefined||incoming.orderEmailRequested===true)),
        whatsappNotificationsConsent: incoming.whatsappNotificationsConsent === true,
        whatsappNotificationsConsentAt: incoming.whatsappNotificationsConsent === true ? occurredAt : null,
        whatsappNotificationsConsentSource: incoming.whatsappNotificationsConsent === true ? "checkout_r12_explicit" : null,
        customerSnapshot: { id: actorId, name: text(customer.name, 120) || text(incoming.userName, 120), email: decoded?.email || "", phone, phoneE164 },
        deliverySnapshot: deliveryMode === "pickup" ? null : { cep: text(delivery.cep, 20), street: text(delivery.street, 180), number: text(delivery.number, 30), district, complement: text(delivery.complement, 180), reference: text(delivery.reference, 240) },
      };
      if (deliveryMode === "delivery" && (text(delivery.street).length < 4 || streetNeedsClarification(delivery.street) || !text(delivery.number) || !inspectDistrict(district).valid || ![0, 8].includes(text(delivery.cep).replace(/\D/g, "").length))) throw new Error("ADDRESS_INVALID");
      const event = buildOrderCreatedEvent({ orderId: orderRef.id, order: canonicalOrder, occurredAt });
      tx.create(orderRef, canonicalOrder);
      // Uso do cupom gravado no MESMO commit do pedido (sem corrida: leituras acima bloqueiam o concorrente).
      if (couponUsage && discount > 0) {
        tx.set(couponUsage.couponRef, { usos: FieldValue.increment(1), ultimoUsoEm: FieldValue.serverTimestamp() }, { merge: true });
        if (couponUsage.markerRef) tx.set(couponUsage.markerRef, { code: couponUsage.code, count: FieldValue.increment(1), lastOrderId: orderRef.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      if(decoded)recordCustomerEmail(tx,orderRef.id,decoded.uid,decoded.email,decoded.email_verified===true,canonicalOrder.orderEmailRequested===true);
      // R291: fila termica nasce atomicamente com o pedido, somente se TODOS os gates estiverem ON.
      // Checkout reusado e agendado nao criam jobs; nenhuma impressao ocorre nesta API.
      for (const job of planSitePrintJobs(orderRef.id, isScheduled, process.env)) {
        tx.create(adminDb.collection("integration_print_jobs").doc(job.id), {
          ...job, status: "pending", created_at: occurredAt, updated_at: occurredAt,
        });
      }

      if (decoded) {
        tx.set(adminDb.collection("Usuarios").doc(decoded.uid), { pedidosFeitos: FieldValue.increment(1) }, { merge: true });
        tx.set(adminDb.doc(`Usuarios/${decoded.uid}/Loyalty/state`), { version: 2, totalOrders: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      tx.create(adminDb.collection(INTEGRATION_COLLECTIONS.outbox).doc(encodeURIComponent(event.event_id)), buildOutboxRecord(event, occurredAt));
      // DFL R228: o intento de mensagem inicial nasce na MESMA transacao
      // do pedido e da outbox. Falhas do Entregas nao cancelam WhatsApp.
      tx.create(adminDb.collection("integration_notification_intents").doc(
        encodeURIComponent(`intent-msg-v1__${event.event_id}`)
      ), {
        intent_id: `intent-msg-v1__${event.event_id}`,
        intent_type: "commercial_message",
        source_event_id: event.event_id,
        source_event_type: event.event_type,
        messaging_event_type: "order.created",
        messaging_source: "site",
        messaging_consent_recorded: incoming.whatsappNotificationsConsent === true,
        messaging_eligible: true,
        order_id: orderRef.id,
        customer_phone: `+55${phone.replace(/\D/g, "")}`,
        customer_name: text(customer.name, 120) || text(incoming.userName, 120) || "Cliente",
        total,
        status: "pending",
        schema_version: 2,
        created_at: occurredAt,
        updated_at: occurredAt,
      });
      // DFL-LATENCY-20261025: durable push dispatch before immediate HTTP 201.
      // A fila do worker de notificacoes recupera mesmo se a tarefa post-response nao executar.
      const pushDispatchId = createHash("sha256").update(`admin-new-order-v1:${orderRef.id}`).digest("hex");
      tx.create(adminDb.collection("AdminPushDispatches").doc(pushDispatchId), {
        protocol: "admin-new-order-v1", retryProtocol: "token-level-v2",
        orderId: orderRef.id,
        customerName: text(customer.name, 120) || text(incoming.userName, 120) || "Cliente",
        total, deliveryMode, status: "retry", attemptCount: 0,
        firstSeenAtMs: Date.now(), nextAttemptAtMs: 0,
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });

      if (rewardRef) tx.update(rewardRef, { used: true, usedAt: FieldValue.serverTimestamp(), usedOrderId: orderRef.id });
      if (slotRef && slotData) tx.set(slotRef, slotData, { merge: true });
      return {
        id: orderRef.id,
        eventId: event.event_id,
        reused: false,
        emailRequested: canonicalOrder.orderEmailRequested===true,
        adminPush: {
          orderId: orderRef.id,
          customerName: text(customer.name, 120) || text(incoming.userName, 120) || "Cliente",
          total,
          deliveryMode,
        },
      };
    });
    const integration = result.reused
      ? { queued: false, sent: true }
      : { queued: true, sent: false };

    // DFL-LATENCY-20261025: a transacao salvou pedido + outbox + fila FCM.
    // Next.js/Vercel after mantem a invocacao viva para tentar os envios apos a resposta.
    // NUNCA bloquear a confirmacao do cliente esperando a projecao ou o FCM.
    if (result.eventId || result.adminPush) {
      after(async () => {
        const dispatchStarted = Date.now();
        const jobs: Promise<unknown>[] = [];
        if (result.eventId) jobs.push((async () => {
          try {
            const relay = await drainIntegrationOutboxEvent(result.eventId!);
            console.info("[orders/create] post-commit relay", {
              eventId: result.eventId, sent: relay.sent, failed: relay.failed,
            });
          } catch (relayError) {
            console.error("[orders/create] outbox preservada para retry", relayError);
          }
        })());
        if (result.adminPush) jobs.push(sendAdminNewOrderPush(result.adminPush));
        if(!result.reused&&result.emailRequested)jobs.push(sendCustomerOrderEmail(result.id));
        const outcomes = await Promise.allSettled(jobs);
        for (const outcome of outcomes) if (outcome.status === "rejected")
          console.error("[orders/create] tarefa pos-resposta falhou; filas persistidas", outcome.reason);
        console.info("[orders/create] post-commit dispatch", {
          orderId: result.id, durationMs: Date.now() - dispatchStarted,
          tasks: jobs.length, rejected: outcomes.filter(o => o.status === "rejected").length,
        });
      });
    }

    finishRouteTrace(trace,"ok",{status:result.reused?200:201,reused:result.reused,integrationSent:integration.sent,dispatchDeferred: true});
    return NextResponse.json(
      {
        ok: true,
        id: result.id,
        integration,
        reused: result.reused,
      },
      {
        status: result.reused ? 200 : 201,
        headers:{"x-dfl-trace-id":trace.id},
      },
    );
  } catch (error) {
    const rawCode = String((error && typeof error === "object" && "code" in error) ? (error as { code?: unknown }).code ?? "" : "").toLowerCase();
    const original = error instanceof Error ? error.message : "ORDER_FAILED";
    const message = rawCode.includes("resource-exhausted") || rawCode === "8" || /quota|resource exhausted/i.test(original) ? "SERVICE_BUSY" : rawCode.includes("permission-denied") || rawCode === "7" ? "SERVICE_CONFIG" : rawCode.includes("unavailable") || rawCode === "14" ? "SERVICE_UNAVAILABLE" : original;
    const known = /^(AUTH_REQUIRED|PAYLOAD_INVALID|IDEMPOTENCY_|CART_INVALID|ADDON_DUPLICATE|PRODUCT_UNAVAILABLE|ADDON_UNAVAILABLE|ADDON_SELECTION_INVALID|ADDON_POLICY_INVALID|ADDON_GROUP_INVALID|ADDON_GROUP_SELECTION_INVALID|UPSELL_|PRICE_CHANGED|DELIVERY_CHANGED|COUPON_|REWARD_|SCHEDULE_|STORE_MAINTENANCE|STORE_PICKUP_ONLY|PAYMENT_INVALID|PHONE_INVALID|ADDRESS_INVALID|SERVICE_BUSY|SERVICE_CONFIG|SERVICE_UNAVAILABLE)/.test(message);
    if (!known) console.error("[orders/create] exception_category", {
      traceId: trace.id,
      failureKind: safeOrderFailureKind(error),
      exceptionName: error instanceof Error ? error.name : "unknown",
    });
    // Recusa de regra de negocio (endereco, cupom, loja fechada...) nao e falha do servidor: registra como aviso, sem alarme falso.
    finishRouteTrace(trace,known?"degraded":"error",{errorCode:errorCode(error),businessCode:known?message:"ORDER_FAILED",status:known?409:500,failureKind: known?"BUSINESS_REJECTION":safeOrderFailureKind(error)});
    return NextResponse.json({ok:false,error:known?message:"ORDER_FAILED"},{status:known?409:500,headers:{"x-dfl-trace-id":trace.id}});
  }
}
