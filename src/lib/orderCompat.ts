import type { Addon } from "@/data/addons";

export type CompatOrderItem = {
  id?: string;
  name: string;
  quantity: number;
  price: number;
  selectedAddons: Addon[];
  observation: string;
  /** Snapshot do combo, só leitura: qual lanche recebeu o quê e o que veio dentro. */
  unitAdditions?: Array<{ unit: number; added: string[]; productId?: string }>;
  unitRemovals?: Array<{ unit: number; removed: string[]; productId?: string; removedLabels?: string[] }>;
  compositionMissingCount?: number;
  components?: unknown[];
  registroOperacional?: { texto: string };
};

export function orderDateToDate(value: unknown): Date | null {
  if (!value) return null;

  try {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

    if (typeof value === "object" && value !== null) {
      const v = value as { toDate?: () => Date; seconds?: number; _seconds?: number };
      if (typeof v.toDate === "function") {
        const date = v.toDate();
        return Number.isNaN(date.getTime()) ? null : date;
      }
      const seconds = Number(v.seconds ?? v._seconds);
      if (Number.isFinite(seconds)) return new Date(seconds * 1000);
    }

    if (typeof value === "string" || typeof value === "number") {
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date;
    }
  } catch {
    return null;
  }

  return null;
}

export function orderDateToMillis(value: unknown): number {
  return orderDateToDate(value)?.getTime() ?? 0;
}

function positiveQuantity(value: unknown): number {
  const quantity = Math.floor(Number(value));
  return Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
}

function finiteMoney(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : 0;
}

function normalizeAddons(value: unknown): Addon[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((addon) => {
      if (typeof addon === "string") {
        return { id: `legacy-${addon.trim()}`, name: addon, price: 0 } satisfies Addon;
      }
      if (!addon || typeof addon !== "object") return null;
      const raw = addon as Record<string, unknown>;
      const name = String(raw.name ?? raw.nome ?? "").trim();
      if (!name) return null;
      return {
        id: String(raw.id ?? `legacy-${name}`),
        name,
        price: finiteMoney(raw.price ?? raw.preco),
      } satisfies Addon;
    })
    .filter((addon): addon is Addon => Boolean(addon));
}

export function getOrderItems(order: unknown): CompatOrderItem[] {
  if (!order || typeof order !== "object") return [];
  const rawOrder = order as Record<string, unknown>;
  // A coleção Pedidos possui gerações diferentes.
  // O checkout atual usa `itens`, mas versões intermediárias e integrações
  // também persistiram `items` e `itensObj`. Repetir pedido precisa ler
  // todas sem alterar o snapshot histórico.
  const source = Array.isArray(rawOrder.itens)
    ? rawOrder.itens
    : Array.isArray(rawOrder.items)
      ? rawOrder.items
      : Array.isArray(rawOrder.itensObj)
        ? rawOrder.itensObj
        : [];

  const items: CompatOrderItem[] = [];

  for (const item of source) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const name = String(raw.name ?? raw.nome ?? "").trim();
    if (!name) continue;

    const normalized: CompatOrderItem = {
      name,
      quantity: positiveQuantity(raw.quantity ?? raw.qtd ?? raw.quantidade),
      price: finiteMoney(raw.price ?? raw.preco),
      selectedAddons: normalizeAddons(raw.selectedAddons ?? raw.adicionais),
      observation: String(raw.observation ?? raw.observacao ?? "").trim(),
    };

    if (Array.isArray(raw.unitAdditions) && raw.unitAdditions.length) normalized.unitAdditions = raw.unitAdditions as CompatOrderItem["unitAdditions"];
    if (Array.isArray(raw.unitRemovals) && raw.unitRemovals.length) normalized.unitRemovals = raw.unitRemovals as CompatOrderItem["unitRemovals"];
    if (Array.isArray(raw.components) && raw.components.length) normalized.components = raw.components;
    const operational = raw.registroOperacional as { texto?: unknown } | undefined;
    if (typeof operational?.texto === "string" && operational.texto.trim()) normalized.registroOperacional = { texto: operational.texto.trim() };
    // Sem isto o aviso de "parte da composição não registrada" sumia nas telas que leem o item normalizado.
    if (Number(raw.compositionMissingCount) > 0) normalized.compositionMissingCount = Number(raw.compositionMissingCount);

    const historicalId =
      raw.id ??
      raw.productId ??
      raw.produtoId ??
      raw.product_id;

    if (historicalId != null && String(historicalId).trim()) {
      normalized.id = String(historicalId).trim();
    }

    items.push(normalized);
  }

  return items;
}

export function normalizePaymentMethod(value: unknown): "dinheiro" | "cartao" | "pix" | "outro" {
  const method = String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  if (method.includes("pix")) return "pix";
  if (method.includes("cash") || method.includes("dinheiro")) return "dinheiro";
  if (method.includes("card") || method.includes("cartao") || method.includes("credito") || method.includes("debito")) return "cartao";
  return "outro";
}

export function paymentLabel(value: unknown): string {
  const method = normalizePaymentMethod(value);
  if (method === "pix") return "PIX";
  if (method === "dinheiro") return "DINHEIRO";
  if (method === "cartao") return "CARTÃO";
  return String(value ?? "NÃO INFORMADO").trim() || "NÃO INFORMADO";
}

export function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Preserve a real zero; missing/invalid historical totals are not a zero-price order. */
export function historicalOrderTotal(order:unknown):number|null {
  if(!order||typeof order!=="object")return null;
  const row=order as Record<string,unknown>;
  const raw=row.total??row.valorTotal??row.totalPrice;
  if(typeof raw!=="number"&&(typeof raw!=="string"||!raw.trim()))return null;
  const value=Number(raw);
  return Number.isFinite(value)&&value>=0?value:null;
}
export function formatHistoricalOrderTotal(order:unknown):string {
  const value=historicalOrderTotal(order);
  return value===null?"Valor não informado":value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
}
