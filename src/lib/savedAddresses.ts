/** Identidade do endereço salvo: pequenas diferenças de escrita ("R." × "Rua", acento, pontuação) não criam outro destino. */
import type { SavedAddress } from "@/lib/userProfile";

export const addressKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR").replace(/\b(?:rua|r\.|avenida|av\.)\s+/g, "")
  .replace(/[^a-z0-9]/g, "");

const identity = (a: Pick<SavedAddress, "street" | "number" | "district" | "complement">) =>
  [a.street, a.number, a.district, a.complement || ""].map(addressKey).join("|");

/** Cadastros que representam o mesmo destino (complemento diferente é outro destino). */
export function duplicateAddresses(list: readonly SavedAddress[]): SavedAddress[] {
  const seen = new Map<string, SavedAddress[]>();
  for (const a of list) seen.set(identity(a), [...(seen.get(identity(a)) ?? []), a]);
  return [...seen.values()].find((group) => group.length > 1) ?? [];
}

/** Une só quando o cliente pede: mantém o padrão (ou o primeiro) e aproveita CEP e referência dos demais. */
export function unifyAddresses(list: readonly SavedAddress[]): SavedAddress[] {
  const group = duplicateAddresses(list);
  if (!group.length) return [...list];
  const base = group.find((a) => a.isDefault) ?? group[0];
  const references = [...new Set(group.map((a) => a.reference.trim()).filter(Boolean))];
  const merged = { ...base, cep: base.cep || group.find((a) => a.cep)?.cep || "", reference: references.join(" · ").slice(0, 160) };
  return list.filter((a) => a === base || !group.includes(a)).map((a) => (a === base ? merged : a));
}

/** O endereço salvo que corresponde ao texto gravado no pedido, para guardar uma referência nele. */
export function addressOfOrder(list: readonly SavedAddress[], orderAddress: string): SavedAddress | null {
  const target = addressKey(orderAddress);
  const found = list.filter((a) => target.startsWith(addressKey(`${a.street}, ${a.number}`)));
  return found.length === 1 ? found[0] : null;
}
