/**
 * DFL addon-quantity contract v1 (VIS-CX02) — ADITIVO e DESLIGADO por padrão.
 *
 * Representação canônica: uma LISTA EXPANDIDA de unidades (`selectedAddons`), na qual cada
 * unidade repete o adicional. "Dois ovos + bacon" = [ovo, ovo, bacon].
 *  - Leitores legados (Gestor, impressão, e-mail, Entregas via order.created) já iteram a lista
 *    e portanto exibem/somam as unidades corretas sem nenhuma mudança.
 *  - Limites comerciais (min/max e grupos) contam UNIDADES, não tipos.
 *  - Ligado por padrão (aprovado pelo proprietário). DFL_ADDON_QUANTITY_V1=false desliga no servidor
 *    (volta ao erro ADDON_DUPLICATE, fail-closed) e NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1=false no cliente.
 *  - O snapshot do pedido acrescenta `addonSelections` e `addonContractVersion` somente quando
 *    existe repetição; pedidos sem repetição permanecem byte-a-byte idênticos.
 */
export const ADDON_QUANTITY_CONTRACT_VERSION = 1;
/** Teto técnico já existente no servidor (selectedAddons.length > 20 => CART_INVALID). */
export const ADDON_QUANTITY_MAX_UNITS = 20;

export type AddonUnit = { id: string; name?: string; price?: number };
export type AddonSelection<T extends AddonUnit = AddonUnit> = T & { quantity: number };

/** Autorizado pelo proprietário: ligado por padrão. "false" desliga (fail-closed: volta ao erro ADDON_DUPLICATE). */
export const addonQuantityEnabled = (env: Record<string, string | undefined>) => env.DFL_ADDON_QUANTITY_V1 !== "false";
// A referência literal é substituída no build do Next; o try/catch protege harnesses sem `process`.
export const clientAddonQuantityEnabled = () => {
  try { return process.env.NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1 !== "false"; } catch { return true; }
};

export const addonUnitsHaveRepeats = (units: readonly AddonUnit[]) => new Set(units.map((unit) => unit.id)).size !== units.length;

export function addonUnitCount(units: readonly AddonUnit[], id: string) {
  return units.reduce((count, unit) => (unit.id === id ? count + 1 : count), 0);
}

/** Agrupa preservando a ordem da primeira ocorrência. */
export function groupAddonUnits<T extends AddonUnit>(units: readonly T[]): AddonSelection<T>[] {
  const order: string[] = [];
  const rows = new Map<string, AddonSelection<T>>();
  for (const unit of units) {
    const row = rows.get(unit.id);
    if (row) row.quantity += 1;
    else { order.push(unit.id); rows.set(unit.id, { ...unit, quantity: 1 }); }
  }
  return order.map((id) => rows.get(id)!);
}

/** "2× Ovo, Bacon" — idêntico a "Ovo, Bacon" quando não há repetição. */
export function describeAddonUnits(units: readonly (AddonUnit & { name: string })[]) {
  return groupAddonUnits(units).map((row) => (row.quantity > 1 ? `${row.quantity}× ${row.name}` : row.name)).join(", ");
}
