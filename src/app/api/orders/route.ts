import { couponMillis } from "@/lib/couponPolicy";
import { buildOrderAgreement, normalizeAgreementChoice } from "@/lib/orderAgreement";
import { pausedComponents } from "@/lib/comboAvailability";
import { remoteProduct,remoteAddon,stripUndefinedOrderFields } from "@/lib/orderCatalogAuthority";
import { campaignStamp } from "@/lib/integration/server/campaignStamp";
import { PAYMENT_FACTS_DOC, normalizePaymentFacts } from "@/lib/paymentFacts";
import type { CheckoutPaymentMethod } from "@/lib/checkoutPaymentMethods";
import { sanitizeCampaignOrigin } from "@/lib/commercialLinks";
import { commitCouponUsage, evaluateCouponInTransaction, type CouponCartItem, type CouponUsagePlan } from "@/lib/server/couponTransaction";
import { recordCustomerEmail,sendCustomerOrderEmail } from "@/lib/customerEmail/server";
import { after, NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { phoneCanonicalE164BR } from "@/lib/phoneBR";
import { planSitePrintJobs } from "@/lib/printing/printStationPolicy";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "@/lib/integration/server/admin";
import { sendAdminNewOrderPush } from "@/lib/adminPush/server";
import { buildOrderCreatedEvent, snapshotOrderBundleComponents } from "@/lib/integration/orderEvents";
import { buildOutboxRecord } from "@/lib/integration/contracts";
import { INTEGRATION_COLLECTIONS } from "@/lib/integration/firestore";
import { capacityForTime, normalizeSchedulingConfig, scheduleSlotId } from "@/lib/schedulingConfig";
import { normalizeStoreSettings, evaluateStoreStatus, canPlaceImmediateTestOrder } from "@/lib/storeSchedule";
import { BUSINESS_CONTACT } from "@/lib/businessContact";
import { currentPixKey, PIX_KEY_DOC } from "@/lib/pixKey";
import { isPixMoment } from "@/lib/pixMoment";
import { REFUSAL_LABELS, refusalKey } from "@/lib/baoSignals";
import { recordBaoSignal } from "@/lib/server/baoSignals";
import { effectiveTestEmails, TEST_ACCESS_DOC } from "@/lib/testAccess";
import { isScheduledValueAllowed } from "@/lib/orderSchedulePolicy";
import { addonPolicy, validAddonSelection } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration, inspectProductSelections } from "@/lib/catalogModifierGroups";
import { normalizeCommercialSettings, freeDeliveryThreshold } from "@/lib/commercialSettings";
import { inspectDistrict, matchDeliveryRate } from "@/lib/addressIntelligence";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { drainIntegrationOutboxEvent } from "@/lib/integration/server/relay";
import { errorCode,finishRouteTrace,startRouteTrace } from "@/lib/server/observability";
import { isHmlOrderRuntime } from "@/lib/hmlSeed/policy";
import { ADDON_QUANTITY_CONTRACT_VERSION, addonQuantityEnabled, addonUnitsHaveRepeats, groupAddonUnits } from "@/lib/addonQuantity";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Raw = Record<string, unknown>;
type CartLine = { id: string; quantity: number; selectedAddons: Array<{ id: string }>; observation: string; upsellSourceId?: string; unitRemovals?: unknown; unitAdditions?: unknown };
const MAX_BODY = 180_000;
import { discountOnBase, roundMoney, toCents as cents, changeText, parseChangeCents } from "@/lib/money";
import { comboUnits, describeUnitChoices, normalizeUnitRemovals, normalizeUnitAdditions, unitAccepts } from "@/lib/comboRemovals";
const text = (value: unknown, max = 300) => String(value ?? "").trim().slice(0, max);
const object = (value: unknown): Raw => value && typeof value === "object" && !Array.isArray(value) ? value as Raw : {};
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
    return { id, quantity, selectedAddons, observation:text(raw.observation,300), ...(upsellSourceId?{upsellSourceId}:{}), ...(raw.unitRemovals === undefined ? {} : { unitRemovals: raw.unitRemovals }), ...(raw.unitAdditions === undefined ? {} : { unitAdditions: raw.unitAdditions }) };
  });
}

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

    const agreementChoice = normalizeAgreementChoice(incoming.agreement, {
      delivery: incoming.tipoEntrega !== "pickup",
      scheduled: incoming.isAgendamento === true,
    });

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
            // Só entra quando informado: não muda a identificação de tentativas anteriores.
            ...(incoming.metodoPagamento === "pix" && isPixMoment(incoming.pixMoment) ? { pixMoment: incoming.pixMoment } : {}),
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
            // Ausente quando não há combinado: a identidade dos pedidos já existentes não muda.
            agreement: agreementChoice ?? undefined,
          }),
        )
        .digest("hex");

    const orderRef = adminDb
      .collection("Pedidos")
      .doc(deterministicId);

    const occurredAt = new Date().toISOString();

    // Texto sazonal fixado junto do aviso (CP03); leitura fora da transação e nunca bloqueia o pedido.
    const season = await campaignStamp("order.created", {
      nome: String((incoming.customerSnapshot as { name?: unknown } | undefined)?.name ?? incoming.userName ?? ""),
      pedido: orderRef.id.slice(-8).toUpperCase(),
    });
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
          // A chave do pedido é a do dia em que ele nasceu, mesmo que o Admin troque depois.
          pixKey: existing.metodoPagamento === "pix" ? text(existing.pixKeySnapshot, 120) || BUSINESS_CONTACT.pixKey : undefined,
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
      if (authoritativeStore.mode === "test_open") {
        const testAccessSnap = await tx.get(adminDb.doc(TEST_ACCESS_DOC));
        authoritativeStore.testAllowedEmails = effectiveTestEmails(testAccessSnap.exists ? testAccessSnap.data() : undefined, storeSnap.data());
      }
      // Preserve idempotent recovery above; reject new orders before any commercial writes.
      if (authoritativeStore.mode === "test_open" && (incoming.isAgendamento === true || !canPlaceImmediateTestOrder(authoritativeStore, decoded?.email))) throw new Error("STORE_MAINTENANCE");
      if (authoritativeStore.mode === "platforms_pickup_only" && incoming.tipoEntrega !== "pickup") throw new Error("STORE_PICKUP_ONLY");
      const mayOrderImmediately = evaluateStoreStatus(authoritativeStore).isOpen ||
        canPlaceImmediateTestOrder(authoritativeStore, decoded?.email);
      if (incoming.isAgendamento !== true && !mayOrderImmediately) {
        throw new Error("SCHEDULE_REQUIRED");
      }
      const productIds = [...new Set(lines.flatMap(line=>[line.id,line.upsellSourceId].filter(Boolean) as string[]))];
      const addonIds = [...new Set(lines.flatMap((line) => line.selectedAddons.map((a) => a.id)))];
      const productSnaps = await Promise.all(productIds.map((id) => tx.get(adminDb.collection("CatalogoProdutos").doc(id))));
      const addonSnaps = await Promise.all(addonIds.map((id) => tx.get(adminDb.collection("CatalogoAdicionais").doc(id))));
      const remoteProducts = new Map(productSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() as Raw]));
      const remoteAddons = new Map(addonSnaps.filter((s) => s.exists).map((s) => [s.id, s.data() as Raw]));
      // Resolve children of the actual selected products in the same transaction.
      // The immutable composition is not accepted from the browser payload.
      const readProduct=(id:string)=>{
        const remote=remoteProducts.get(id);
        return remote?remoteProduct(id,remote):null;
      };
      const componentIds=[...new Set(lines.flatMap(line=>(readProduct(line.id)?.bundleItems??[]).map(item=>item.productId)))];
      const missingComponentIds=componentIds.filter(id=>!productIds.includes(id));
      const componentSnaps=await Promise.all(missingComponentIds.map(id=>tx.get(adminDb.collection("CatalogoProdutos").doc(id))));
      for(const snap of componentSnaps)if(snap.exists)remoteProducts.set(snap.id,snap.data() as Raw);
      const componentCatalog=componentIds.flatMap(id=>{const product=readProduct(id);return product?[product]:[];});


      const canonicalItems = lines.map((line) => {
        const remote = remoteProducts.get(line.id);
        const product = remote ? remoteProduct(line.id, remote) : null;
        if (!product || product.disponivel === false) throw new Error("PRODUCT_UNAVAILABLE");
        // Catálogo vivo: combo com item pausado pelo Gestor não vira pedido.
        if (pausedComponents(product, new Map(componentCatalog.map((part) => [part.id, part]))).length) throw new Error("PRODUCT_UNAVAILABLE");
        if (!addonPolicy(product).valid) throw new Error("ADDON_POLICY_INVALID");
        if (!validAddonSelection(product,line.selectedAddons.length)) throw new Error("ADDON_SELECTION_INVALID");
        if (!productGroupConfiguration(product).valid) throw new Error("ADDON_GROUP_INVALID");
        if (!inspectProductSelections(product,line.selectedAddons.map(item=>item.id),{allowRepeat:addonQuantityEnabled(process.env)}).valid) throw new Error("ADDON_GROUP_SELECTION_INVALID");
        const allowed = product.category === "bebidas" ? new Set<string>() : product.addonIds ? new Set(product.addonIds) : null;
        const selectedAddons = line.selectedAddons.map(({ id }) => {
          const remoteRaw = remoteAddons.get(id);
          const addon = remoteRaw ? remoteAddon(id, remoteRaw) : null;
          if (!addon || addon.disponivel === false || (allowed && !allowed.has(id))) throw new Error("ADDON_UNAVAILABLE");
          return { id: addon.id, name: addon.name, price: addon.price };
        });
        let basePrice=product.price;
        if(line.upsellSourceId){
          if(selectedAddons.length) throw new Error("UPSELL_INVALID");
          const sr=remoteProducts.get(line.upsellSourceId);
          const source=sr?remoteProduct(line.upsellSourceId,sr):null;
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

        // Escolha por lanche: só o que existe no combo e foi cobrado, e o recado da cozinha tem de dizer o mesmo.
        let unitRemovals: Array<{ unit: number; productId: string; removed: string[]; removedLabels: string[] }> | undefined;
        let unitAdditions: Array<{ unit: number; productId: string; added: string[] }> | undefined;
        if (line.unitRemovals !== undefined || line.unitAdditions !== undefined) {
          const units = comboUnits(product, componentCatalog);
          const choices = normalizeUnitRemovals(units, line.unitRemovals ?? []);
          const placed = normalizeUnitAdditions(units, line.unitAdditions ?? [], selectedAddons);
          if (!choices || !placed || !line.observation.startsWith(describeUnitChoices(units, choices, placed, selectedAddons))) throw new Error("CART_INVALID");
          // O nome do que sai fica gravado com o pedido: quem consome não consulta o cardápio de hoje.
          unitRemovals = choices.map((choice) => ({ ...choice, productId: units[choice.unit - 1].productId, removedLabels: choice.removed.map((id) => units[choice.unit - 1].removable.find((item) => item.id === id)?.label ?? "") }));
          unitAdditions = placed.map((choice) => ({ ...choice, productId: units[choice.unit - 1].productId }));
        }

        // Integridade na origem: porção cobrada em combo nasce com o lanche dela, venha da tela, do Bão, de um pedido repetido ou de sacola antiga.
        const placeUnits = !product.addonGroups?.length && addonQuantityEnabled(process.env) ? comboUnits(product, componentCatalog) : [];
        const placeable = placeUnits.length > 1 ? selectedAddons.filter((addon) => placeUnits.some((unit) => unitAccepts(unit, addon.id))).length : 0;
        if ((unitAdditions?.reduce((sum, choice) => sum + choice.added.length, 0) ?? 0) < placeable) throw new Error("ADDON_PLACEMENT_REQUIRED");

        return {
          ...product,
          ...(unitRemovals?.length ? { unitRemovals } : {}),
          ...(unitAdditions?.length ? { unitAdditions } : {}),
          ...snapshotOrderBundleComponents(product,componentCatalog,line.quantity),
          price: roundMoney(unitPrice),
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
      const subtotal = roundMoney(canonicalItems.reduce((sum, item) => sum + item.price * item.quantity, 0));
      if (cents(subtotal) !== cents(Number(body.subtotal)) || cents(subtotal) !== cents(Number(incoming.subtotal))) throw new Error("PRICE_CHANGED");

      const deliveryMode: "pickup" | "delivery" = incoming.tipoEntrega === "pickup" ? "pickup" : "delivery";
      const delivery = object(incoming.deliverySnapshot);
      const district = text(delivery.district, 120);
      if (deliveryMode === "delivery" && !inspectDistrict(district).valid) throw new Error("ADDRESS_INVALID");
      const [ratesSnap, deliverySettingsSnap, commercialSnap] = await Promise.all([
        tx.get(adminDb.doc("TaxasDeEntrega/bairros/lista/tabela")), tx.get(adminDb.doc("settings/delivery")), tx.get(adminDb.doc("settings/commercial")),
      ]);
      let fee = 0;
      let deliveryBaseFee=0, deliveryThreshold:number|null=null;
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
        deliveryBaseFee=fee;deliveryThreshold=threshold;
        if (threshold !== null && subtotal >= threshold) fee = 0;
      }
      fee = roundMoney(fee);
      if (cents(fee) !== cents(Number(incoming.taxaEntrega))) throw new Error("DELIVERY_CHANGED");

      const discountInput = object(body.discount);
      const code = text(discountInput.code, 80).toUpperCase();
      const rewardId = text(discountInput.rewardId, 160);
      let discount = 0;
      let discountTerms:{type:"percent"|"fixed";value:number;minOrder:number}|null=null;
      let rewardRef: FirebaseFirestore.DocumentReference | null = null;
      let couponUsage: CouponUsagePlan | null = null;
      let couponSnapshot: Raw | null = null;
      if (rewardId) {
        if (!decoded) throw new Error("REWARD_AUTH_REQUIRED");
        rewardRef = adminDb.doc(`Usuarios/${decoded.uid}/RecompensasRecebidas/${rewardId}`);
        const snap = await tx.get(rewardRef); if (!snap.exists) throw new Error("REWARD_NOT_FOUND");
        const reward = snap.data() as Raw;
        if (text(reward.code).toUpperCase() !== code || reward.used === true) throw new Error("REWARD_INVALID");
        const expires = timestampMillis(reward.expiresAt); if (expires && expires < Date.now()) throw new Error("REWARD_EXPIRED");
        const minOrder = Math.max(0, Number(reward.minOrder) || 0); if (subtotal < minOrder) throw new Error("REWARD_CHANGED");
        discountTerms={type:reward.discountType === "percent" ? "percent" : "fixed",value:Math.max(0, Number(reward.discountValue)||0),minOrder};
        discount = discountOnBase(discountTerms.type,discountTerms.value,subtotal);
      } else if (code) {
        // Autoridade única (couponPolicy + couponTransaction): elegibilidade, primeira compra, limites e itens elegíveis decididos AQUI, na transação.
        const evaluation = await evaluateCouponInTransaction(tx, adminDb, { code, uid: decoded?.uid ?? null, items: canonicalItems as unknown as CouponCartItem[], subtotal, now: Date.now(), millis: couponMillis });
        discount = evaluation.discount; couponSnapshot = evaluation.snapshot; couponUsage = evaluation.usage; discountTerms = evaluation.terms;
      }
      if (cents(discount) !== cents(Number(discountInput.expectedDiscount ?? incoming.desconto ?? 0))) throw new Error(code ? "COUPON_CHANGED" : "PRICE_CHANGED");
      discount = roundMoney(discount);
      const total = roundMoney(Math.max(0, subtotal + fee - discount));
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
      const paymentSnap = await tx.get(adminDb.doc(`settings/${PAYMENT_FACTS_DOC}`));
      if (normalizePaymentFacts(paymentSnap.exists ? paymentSnap.data() : null).disabledMethods.includes(method as CheckoutPaymentMethod)) throw new Error("PAYMENT_DISABLED");
      // Troco é conferido aqui: texto que não é valor, ou menor que o total, não vira pedido.
      const change = method === "dinheiro" ? parseChangeCents(incoming.trocoPara) : null;
      if (Number.isNaN(change)) throw new Error("PAYMENT_CHANGE_INVALID");
      if (change !== null && change < cents(total)) throw new Error("PAYMENT_CHANGE_SHORT");
      let pixKey = "";
      if (method === "pix") {
        // Sem escolha, o Pix é na entrega ou retirada; valor desconhecido não é interpretado.
        if (incoming.pixMoment && !isPixMoment(incoming.pixMoment)) throw new Error("PAYMENT_PIX_MOMENT_REQUIRED");
        const pixSnap = await tx.get(adminDb.doc(PIX_KEY_DOC));
        pixKey = currentPixKey(pixSnap.exists ? pixSnap.data() : undefined, BUSINESS_CONTACT.pixKey);
        if (!pixKey) throw new Error("PAYMENT_UNAVAILABLE");
      }
      const phoneE164 = phoneCanonicalE164BR(incoming.userPhone);
      if (!phoneE164) throw new Error("PHONE_INVALID");
      const phone = phoneE164.slice(3);
      const customer = object(incoming.customerSnapshot);
      const canonicalOrder: Raw = {
        userId: actorId,
        clientRequestId,
        requestFingerprint, userName: text(incoming.userName, 120) || text(decoded?.name, 120) || "Cliente", userEmail: decoded?.email || "", userPhone: phone,
        itens: canonicalItems.map(stripUndefinedOrderFields), subtotal, taxaEntrega: fee, desconto: discount, cupom: discount > 0 && code ? code : null, ...(couponSnapshot && discount > 0 ? { couponSnapshot } : {}), rewardId: rewardId || null, total,
        metodoPagamento: method, ...(method === "pix" ? { pixMoment: isPixMoment(incoming.pixMoment) ? incoming.pixMoment : "entrega" } : {}), trocoPara: change === null ? null : changeText(change), observacao: text(incoming.observacao, 300) || null,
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
        commercialTerms:{version:1,mode:deliveryMode,district:deliveryMode==="pickup"?"":district,deliveryBaseFee,deliveryThreshold,discount:discountTerms},
        scheduledFor: isScheduled ? scheduledFor : null, scheduledLabel: isScheduled ? text(incoming.scheduledLabel, 100) : null,
        scheduleWindowMinutes: isScheduled ? 30 : null, sourceSystem: "dfl_site", orderSchemaVersion: 3,
        ...(isHmlOrderRuntime(process.env) ? { hmlSynthetic: true } : {}),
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
      const agreement = buildOrderAgreement(agreementChoice, { occurredAt, scheduledFor: isScheduled ? scheduledFor : null });
      if (agreement) canonicalOrder.agreement = agreement;
      const event = buildOrderCreatedEvent({ orderId: orderRef.id, order: canonicalOrder, occurredAt });
      // Referência histórica: a chave que valia quando este pedido nasceu (só no pedido, não no evento).
      if (pixKey) canonicalOrder.pixKeySnapshot = pixKey;
      tx.create(orderRef, canonicalOrder);
      // Uso do cupom gravado no MESMO commit do pedido (sem corrida: leituras acima bloqueiam o concorrente).
      if (couponUsage && discount > 0) commitCouponUsage(tx, couponUsage, orderRef.id);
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
        ...season,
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
        pixKey: pixKey || undefined,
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
        pixKey: result.pixKey,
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
    const known = /^(AUTH_REQUIRED|PAYLOAD_INVALID|IDEMPOTENCY_|CART_INVALID|ADDON_DUPLICATE|PRODUCT_UNAVAILABLE|ADDON_UNAVAILABLE|ADDON_SELECTION_INVALID|ADDON_POLICY_INVALID|ADDON_GROUP_INVALID|ADDON_GROUP_SELECTION_INVALID|ADDON_PLACEMENT_REQUIRED|UPSELL_|PRICE_CHANGED|DELIVERY_CHANGED|COUPON_|REWARD_|SCHEDULE_|PAYMENT_|STORE_MAINTENANCE|STORE_PICKUP_ONLY|PAYMENT_INVALID|PHONE_INVALID|ADDRESS_INVALID|SERVICE_BUSY|SERVICE_CONFIG|SERVICE_UNAVAILABLE)/.test(message);
    if (!known) console.error("[orders/create] exception_category", {
      traceId: trace.id,
      failureKind: safeOrderFailureKind(error),
      exceptionName: error instanceof Error ? error.name : "unknown",
    });
    // Recusa de regra de negocio (endereco, cupom, loja fechada...) nao e falha do servidor: registra como aviso, sem alarme falso.
    // O gestor vê quantas vezes cada recusa barrou um pedido (só a contagem).
    if (known && REFUSAL_LABELS[refusalKey(message)]) after(() => recordBaoSignal("refusal", refusalKey(message)));
    finishRouteTrace(trace,known?"degraded":"error",{errorCode:errorCode(error),businessCode:known?message:"ORDER_FAILED",status:known?409:500,failureKind: known?"BUSINESS_REJECTION":safeOrderFailureKind(error)});
    return NextResponse.json({ok:false,error:known?message:"ORDER_FAILED"},{status:known?409:500,headers:{"x-dfl-trace-id":trace.id}});
  }
}
