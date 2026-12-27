/** O que falta no registro para a cozinha preparar e a entrega sair. Só lê o que foi gravado: não completa nada. */
import { adminOrderAddress } from "./adminOrderAddress";
import { composeOrder } from "./orderComposition";

export function preparationGaps(raw: unknown): string[] {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const view = composeOrder(order), gaps: string[] = [];
  if (!view.items.length) gaps.push("Itens não registrados");
  for (const item of view.items) {
    const combo = /^combo\b/i.test(item.name);
    if (item.missingComponents > 0 || (combo && !item.components.length)) gaps.push(`${item.name}: composição não registrada`);
    const loose = item.sandwiches > 1 ? item.addons.filter((addon) => !addon.distribution || addon.distribution.unassigned > 0) : [];
    if (loose.length) gaps.push(`${item.name}: adicional sem lanche definido (${loose.map((addon) => addon.name).join(", ")})`);
  }
  if (order.tipoEntrega === "delivery" && !adminOrderAddress(order).summary) gaps.push("Endereço de entrega não registrado");
  return gaps;
}
