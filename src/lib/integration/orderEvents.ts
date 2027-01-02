// src/lib/integration/orderEvents.ts

import { readOrderAgreement, type OrderAgreement } from "../orderAgreement";
import {
  buildIntegrationEvent,
  type IntegrationEventEnvelope,
} from "./contracts";
import {
  integrationEventId,
} from "./idempotency";
import { products as fallbackProducts } from "@/data/products";
import { resolveBundleItems } from "@/lib/catalogComposition";
import { comboDrinkGaps, drinksMentioned } from "@/lib/comboDrinkCheck";
import { unitComposition, type UnitComposition } from "../orderComposition";

export type DflSiteOrderItemSnapshotV1 = {
  id: string; name: string; quantity: number; unitPrice: number; lineTotal: number;
  category: string | null;
  detailsTitle: string | null; detailsItems: string[]; includedExtras: string | null;
  compositionSnapshotVersion?: 2;
  compositionMissingCount?: number;
  components: { id: string; name: string; category: string | null; quantity: number; origin: "included_in_bundle"; note: string | null }[];
  selectedAddons: { id: string; name: string; price: number }[]; observation: string | null;
  /** Aditivo: escolhas por lanche, para cada um dos `quantity` combos. Ausente = não afirmar distribuição. */
  composition?: UnitComposition;
};

export type DflSiteOrderEventPayloadV1 = {
  commercialRevisionRef?: {revision:number;eventId:string};
  agreement?: OrderAgreement;
  orderId: string;
  sourceSystem: "dfl_site";
  orderSchemaVersion: number;
  hmlSynthetic?: true;
  returnResolution?: { kind: "delivered_new_attempt"; attemptId: string | null; at: string };
  userId: string;
  customerMode: "google" | "guest";
  checkoutChannel: "site" | "whatsapp";
  customerSnapshot: {
    id: string;
    name: string;
    email: string;
    phone: string;
    phoneE164: string;
  } | null;
  tipoEntrega: "delivery" | "pickup";
  deliverySnapshot: {
    cep: string;
    street: string;
    number: string;
    district: string;
    complement: string;
    reference: string;
  } | null;
  itens: DflSiteOrderItemSnapshotV1[];
  subtotal: number;
  taxaEntrega: number;
  desconto: number;
  cupom: string | null;
  rewardId: string | null;
  campaignOrigin?: string | null;
  total: number;
  originalTotal: number;
  metodoPagamento: string;
  trocoPara: string | null;
  observacao: string | null;
  status: string;
  cancelReasonCode?: string | null;
  cancelReasonLabel?: string | null;
  cancelPublicMessage?: string | null;
  cancelItemProductIds?: string[];
  isAgendamento: boolean;
  scheduledFor: string | null;
  scheduledLabel: string | null;
  scheduleWindowMinutes: number | null;
  statusUpdatedAt: string | null;
  /** Separate commercial acceptance proof; never implies consent. */
  commercialAcceptedAt?: string;
  acceptanceOnly?: true;
  paymentMomentOnly?: true;
  paymentConfirmed?: true;
};

const objectValue = (
  value: unknown,
): Record<string, unknown> =>
  value &&
  typeof value === "object" &&
  !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (
  value: unknown,
) => String(value ?? "").trim();

const money = (value: unknown) => {
  const amount=Number(value);
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : 0;
};

// R44: Site e autoridade pelo valor comercial exato em centavos.
// Nao arredondar R$ 41,99 para R$ 42,00 ao emitir order.created/updated.
const deliveryProjectedTotal = (value: unknown) => money(value);

const nullableText = (
  value: unknown,
) => {
  const normalized = text(value);
  return normalized || null;
};

type OrderComponent = DflSiteOrderItemSnapshotV1["components"][number];

const beverageSpecs = [
  { id: "kuat-2l", name: "Kuat Guaraná 2L", pattern: /\bkuat(?: guarana)? 2l\b/ },
  { id: "fanta-1l", name: "Fanta 1L", pattern: /\bfanta 1l\b/ },
  { id: "coca-1l-zero", name: "Coca-Cola 1L Zero", pattern: /\bcoca(?: cola)? 1l zero\b/ },
  { id: "coca-1l", name: "Coca-Cola 1L", pattern: /\bcoca(?: cola)? 1l\b(?!\s+zero)/ },
  { id: "coca-2l", name: "Coca-Cola 2L", pattern: /\bcoca(?: cola)? 2l\b/ },
] as const;

const normalizedCompositionText = (value: unknown) => text(value)
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR")
  .replace(/([0-9])\s+(ml|l)\b/g, "$1$2")
  .replace(/[-–—+_,.;:()[\]]/g, " ")
  .replace(/\s+/g, " ")
  .trim();

function legacyBeverageComponents(
  item: Record<string, unknown>,
  lineQuantity: number,
  explicit: OrderComponent[],
): OrderComponent[] {
  if (explicit.some((component) => normalizedCompositionText(component.category) === "bebidas")) {
    return explicit;
  }

  // DFL-R68-STANDALONE-DRINK-GUARD: bebida avulsa nunca e componente de si mesma.
  // Mantem a inferencia legada para combos que incluem bebida como parte do pacote.
  const mainId = text(item.id);
  const mainName = normalizedCompositionText(item.name);
  const mainCategory = normalizedCompositionText(item.category);
  if (mainCategory === "bebidas" || beverageSpecs.some((spec) =>
    spec.id === mainId || normalizedCompositionText(spec.name) === mainName
  )) return explicit;

  const detailValues = Array.isArray(item.detailsItems) ? item.detailsItems : [];
  const source = normalizedCompositionText([
    item.name,
    item.description,
    item.detailsTitle,
    ...detailValues,
    item.includedExtras,
  ].map(text).filter(Boolean).join(" | "));

  const inferred = beverageSpecs.flatMap<OrderComponent>((spec) => {
    if (!spec.pattern.test(source)) return [];
    const before = source.slice(0, source.search(spec.pattern));
    const amountMatch = before.match(/(?:^|[| ])(\d+)\s*(?:x\s*)?$/);
    const amount = Math.max(1, Math.trunc(Number(amountMatch?.[1]) || 1));
    const catalogProduct = fallbackProducts.find((product) => product.id === spec.id);
    return [{
      id: catalogProduct?.id || spec.id,
      name: catalogProduct?.name || spec.name,
      category: "bebidas",
      quantity: amount * lineQuantity,
      origin: "included_in_bundle" as const,
      note: "Composição legada reconhecida no catálogo",
    }];
  });

  return [...explicit, ...inferred];
}

/** Persist the composition from the same authoritative catalog read used for checkout.
 * Quantities are total per order line. Only resolved catalog links are operational.
 * Text is a warning, never a component. Earlier records keep their historical semantics. */
export function snapshotOrderBundleComponents(product:typeof fallbackProducts[number],catalog:typeof fallbackProducts,quantity:number) {
  const resolved=resolveBundleItems(product,catalog);
  const explicit=resolved.flatMap(component=>component.product?[{id:component.product.id,name:component.product.name,category:component.product.category||null,quantity:component.quantity*quantity,origin:"included_in_bundle" as const,note:component.note??null}]:[]);
  const textHints=product.bundleItems?.length?comboDrinkGaps(product,catalog).length:
    /combo|promo/i.test(product.category+" "+product.name)?drinksMentioned(product).length:0;
  return {compositionSnapshotVersion:2 as const,components:explicit,compositionMissingCount:Math.max(resolved.filter(component=>!component.product).length,textHints)};
}
function storedOrderComponents(value:unknown):OrderComponent[] {
  if(!Array.isArray(value))return [];
  return value.flatMap(raw=>{
    const c=objectValue(raw);const id=text(c.id),name=text(c.name),quantity=Number(c.quantity);
    if(!id||!name||!Number.isSafeInteger(quantity)||quantity<=0)return [];
    return [{id,name,quantity,category:nullableText(c.category),origin:"included_in_bundle" as const,note:nullableText(c.note)}];
  });
}
export const orderItemsSnapshot = (value: unknown): DflSiteOrderItemSnapshotV1[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw) => {
    const item = objectValue(raw); const id = text(item.id); const name = text(item.name);
    if (!id || !name) return [];
    const quantity = Math.max(1, Math.trunc(money(item.quantity) || 1));
    const unitPrice = Math.max(0, money(item.price));
    const detailsItems = Array.isArray(item.detailsItems) ? item.detailsItems.map(text).filter(Boolean) : [];
    const selectedAddons = Array.isArray(item.selectedAddons) ? item.selectedAddons.flatMap((rawAddon) => {
      const addon = objectValue(rawAddon); const addonId = text(addon.id); const addonName = text(addon.name);
      return addonId && addonName ? [{ id: addonId, name: addonName, price: Math.max(0, money(addon.price)) }] : [];
    }) : [];
    const fallback=fallbackProducts.find((product)=>product.id===id);
    const productForComposition={...(fallback??{}),...item,id,name,quantity,price:unitPrice,category:text(item.category)||fallback?.category||""} as typeof fallbackProducts[number];
    const explicitComponents=resolveBundleItems(productForComposition,fallbackProducts).flatMap((component)=>component.product?[{id:component.product.id,name:component.product.name,category:component.product.category||null,quantity:component.quantity*quantity,origin:"included_in_bundle" as const,note:component.note??null}]:[]);
    const stored=item.compositionSnapshotVersion===1||item.compositionSnapshotVersion===2;
    const components=stored?storedOrderComponents(item.components):legacyBeverageComponents(item,quantity,explicitComponents);
    return [{ id, name, quantity, unitPrice, lineTotal: money(unitPrice * quantity), category:text(item.category)||fallback?.category||null, detailsTitle: nullableText(item.detailsTitle), detailsItems, includedExtras: nullableText(item.includedExtras), components, ...(item.compositionSnapshotVersion===2?{compositionSnapshotVersion:2 as const}:{}), ...(stored&&Number.isSafeInteger(item.compositionMissingCount)&&Number(item.compositionMissingCount)>0?{compositionMissingCount:Number(item.compositionMissingCount)}:{}), selectedAddons, ...(composed => composed ? { composition: composed } : {})(stored ? unitComposition({ ...item, components, quantity }) : null), observation: nullableText(item.observation) }];
  });
};

const customerSnapshotFromOrder = (
  raw: Record<string, unknown>,
): DflSiteOrderEventPayloadV1["customerSnapshot"] => {
  const customer =
    objectValue(raw.customerSnapshot);

  const id =
    text(customer.id) ||
    text(raw.userId);

  if (!id) return null;

  return {
    id,
    name:
      text(customer.name) ||
      text(raw.userName),
    email:
      text(customer.email) ||
      text(raw.userEmail),
    phone:
      text(customer.phone) ||
      text(raw.userPhone),
    phoneE164:
      text(customer.phoneE164),
  };
};

const deliverySnapshotFromOrder = (
  raw: Record<string, unknown>,
  tipoEntrega: "delivery" | "pickup",
): DflSiteOrderEventPayloadV1["deliverySnapshot"] => {
  if (tipoEntrega === "pickup") {
    return null;
  }

  const delivery =
    objectValue(raw.deliverySnapshot);

  return {
    cep: text(delivery.cep),
    street: text(delivery.street),
    number: text(delivery.number),
    district: text(delivery.district),
    complement:
      text(delivery.complement),
    reference:
      text(delivery.reference),
  };
};

const returnResolutionOf=(value:unknown)=>{
  const saved=value as {kind?:unknown;attemptId?:unknown;at?:unknown}|null|undefined;
  return saved?.kind==='delivered_new_attempt'?{returnResolution:{kind:'delivered_new_attempt' as const,attemptId:typeof saved.attemptId==='string'?saved.attemptId:null,at:String(saved.at??'')}}:{};
};

export function buildDflSiteOrderPayloadV1(
  orderId: string,
  rawOrder: Record<string, unknown>,
  overrides?: {
    status?: string;
    statusUpdatedAt?: string | null;
  },
): DflSiteOrderEventPayloadV1 {
  const tipoEntrega =
    rawOrder.tipoEntrega === "pickup"
      ? "pickup"
      : "delivery";

  return {
    orderId,
    sourceSystem: "dfl_site",
    ...(Number.isSafeInteger(rawOrder.commercialRevision)&&Number(rawOrder.commercialRevision)>0&&typeof rawOrder.commercialRevisionEventId==="string"?{commercialRevisionRef:{revision:Number(rawOrder.commercialRevision),eventId:rawOrder.commercialRevisionEventId}}:{}),
    orderSchemaVersion:
      Number(rawOrder.orderSchemaVersion) ||
      2,
    // Só a homologação marca; a afirmação de nova tentativa leva a tentativa anterior e a hora, sem o operador.
    ...(rawOrder.hmlSynthetic===true?{hmlSynthetic:true as const}:{}),
    ...returnResolutionOf(rawOrder.returnResolution),
    userId: text(rawOrder.userId),
    customerMode: rawOrder.customerMode === "guest" ? "guest" : "google",
    checkoutChannel: rawOrder.checkoutChannel === "whatsapp" ? "whatsapp" : "site",
    customerSnapshot:
      customerSnapshotFromOrder(rawOrder),
    tipoEntrega,
    deliverySnapshot:
      deliverySnapshotFromOrder(
        rawOrder,
        tipoEntrega,
      ),
    itens: orderItemsSnapshot(rawOrder.itens),
    subtotal: money(rawOrder.subtotal),
    taxaEntrega:
      money(rawOrder.taxaEntrega),
    desconto: money(rawOrder.desconto),
    cupom: nullableText(rawOrder.cupom),
    rewardId:
      nullableText(rawOrder.rewardId),
    ...(nullableText(rawOrder.campaignOrigin) ? { campaignOrigin: nullableText(rawOrder.campaignOrigin) } : {}),
    total: deliveryProjectedTotal(rawOrder.total),
    originalTotal: money(rawOrder.total),
    metodoPagamento:
      text(rawOrder.metodoPagamento),
    ...((rawOrder.isPaid===true||rawOrder.pago===true||['paid','pago','approved','aprovado','confirmed','confirmado'].includes(text(rawOrder.paymentStatus||rawOrder.statusPagamento).toLowerCase()))&&/pix/i.test(text(rawOrder.metodoPagamento))?{paymentConfirmed:true as const}:{}),
    // Pix: o cliente escolheu pagar antes ou ao receber. Ausente em pedido sem a escolha.
    ...(/pix/i.test(text(rawOrder.metodoPagamento))?{pixMoment:rawOrder.pixMoment==='antecipado'?'antecipado' as const:'entrega' as const}:{}),
    trocoPara:
      nullableText(rawOrder.trocoPara),
    observacao:
      nullableText(rawOrder.observacao),
    status:
      overrides?.status ??
      text(rawOrder.status),
    cancelReasonCode: nullableText(rawOrder.cancelReasonCode),
    cancelReasonLabel: nullableText(rawOrder.cancelReasonLabel),
    cancelPublicMessage: nullableText(rawOrder.cancelPublicMessage),
    cancelItemProductIds: Array.isArray(rawOrder.cancelItemProductIds)
      ? rawOrder.cancelItemProductIds.map((value) => text(value)).filter(Boolean)
      : [],
    isAgendamento:
      rawOrder.isAgendamento === true,
    scheduledFor: nullableText(rawOrder.scheduledFor),
    scheduledLabel: nullableText(rawOrder.scheduledLabel),
    scheduleWindowMinutes: rawOrder.isAgendamento === true ? Math.max(0, Math.trunc(money(rawOrder.scheduleWindowMinutes) || 30)) : null,
    statusUpdatedAt:
      overrides?.statusUpdatedAt ??
      null,
  };
}

export function buildOrderCreatedEvent(
  input: {
    orderId: string;
    order: Record<string, unknown>;
    occurredAt: string;
  },
): IntegrationEventEnvelope<DflSiteOrderEventPayloadV1> {
  return buildIntegrationEvent({
    event_id: integrationEventId({
      event_type: "order.created",
      entity_id: input.orderId,
      occurrence_id: "created",
    }),
    event_type: "order.created",
    occurred_at: input.occurredAt,
    source_system: "dfl_site",
    entity_type: "order",
    entity_id: input.orderId,
    payload: {
      ...buildDflSiteOrderPayloadV1(
        input.orderId,
        input.order,
      ),
      // Contrato "Combinado com o cliente" v1: só na criação e só quando existe.
      ...agreementField(input.order),
    },
  });
}

function agreementField(order: Record<string, unknown>) {
  const agreement = readOrderAgreement(order.agreement);
  return agreement ? { agreement } : {};
}

export function buildOrderUpdatedEvent(
  input: {
    orderId: string;
    order: Record<string, unknown>;
    status: string;
    occurredAt: string;
    occurrenceId: string;
  },
): IntegrationEventEnvelope<DflSiteOrderEventPayloadV1> {
  return buildIntegrationEvent({
    event_id: integrationEventId({
      event_type: "order.updated",
      entity_id: input.orderId,
      occurrence_id:
        input.occurrenceId,
    }),
    event_type: "order.updated",
    occurred_at: input.occurredAt,
    source_system: "dfl_site",
    entity_type: "order",
    entity_id: input.orderId,
    payload:
      buildDflSiteOrderPayloadV1(
        input.orderId,
        input.order,
        {
          status: input.status,
          statusUpdatedAt:
            input.occurredAt,
        },
      ),
  });
}

/** BOT SYNC: acceptance is an operational event even when WhatsApp is off.
 * The old tracking-acceptance handoff remains independent of this outbox.
 */
export function buildOrderAcceptedSyncEvent(input:{
  orderId:string;order:Record<string,unknown>;status:'Pendente'|'Agendado';acceptedAt:string;
}):IntegrationEventEnvelope<DflSiteOrderEventPayloadV1>{
  if(!Number.isFinite(Date.parse(input.acceptedAt)))throw Error('INVALID_ACCEPTANCE_CLOCK');
  const event=buildOrderUpdatedEvent({orderId:input.orderId,order:input.order,status:input.status,
    occurredAt:input.acceptedAt,occurrenceId:'commercial-acceptance-v1'});
  return {...event,payload:{...event.payload,commercialAcceptedAt:input.acceptedAt,acceptanceOnly:true}};
}
