/** Fatos comerciais de pagamento (`settings/paymentFacts`): o administrador inclui, altera e desativa; o Bão só lê.
 * Três estados diferentes: aceito, não aceito (decisão explícita) e não informado (sem registro ou desativado).
 * Os meios do fechamento (Pix, cartão, dinheiro) podem ser desligados pelo administrador; sem decisão registrada, os três valem. */
import { CHECKOUT_PAYMENT_METHODS, type CheckoutPaymentMethod } from "@/lib/checkoutPaymentMethods";

export const PAYMENT_FACTS_DOC = "paymentFacts";
export const FACT_CATEGORIES = [
  ["brand", "Bandeira de cartão"], ["voucher", "Vale-refeição ou alimentação"], ["modality", "Outra forma de pagar"], ["benefit", "Benefício"], ["condition", "Condição comercial"],
] as const;
export type FactCategory = typeof FACT_CATEGORIES[number][0];
export type FactStatus = "accepted" | "refused" | "disabled";
export type PaymentFact = { id: string; category: FactCategory; name: string; status: FactStatus; note: string };
export type PaymentFacts = { facts: PaymentFact[]; deliveryTime: string; disabledMethods: CheckoutPaymentMethod[] };
export const EMPTY_PAYMENT_FACTS: PaymentFacts = { facts: [], deliveryTime: "", disabledMethods: [] };

const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
export const plainFact = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function normalizePaymentFacts(raw: unknown): PaymentFacts {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const seen = new Set<string>();
  const facts = (Array.isArray(source.facts) ? source.facts : []).slice(0, 60).flatMap((entry) => {
    const item = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    const category = FACT_CATEGORIES.find(([key]) => key === item.category)?.[0];
    const name = clean(item.name, 40);
    const status: FactStatus | null = item.status === "accepted" || item.status === "refused" || item.status === "disabled" ? item.status : null;
    const id = category && plainFact(name) ? `${category}:${plainFact(name)}` : "";
    if (!category || !status || !id || seen.has(id)) return [];
    seen.add(id);
    return [{ id, category, name, status, note: clean(item.note, 140) }];
  });
  const off = CHECKOUT_PAYMENT_METHODS.filter((method) => Array.isArray(source.disabledMethods) && source.disabledMethods.includes(method));
  // Nunca deixa o pedido sem forma de pagar: registro que desligaria todas é ignorado.
  return { facts, deliveryTime: clean(source.deliveryTime, 140), disabledMethods: off.length < CHECKOUT_PAYMENT_METHODS.length ? off : [] };
}

/** Sem leitura confirmada (null) a tela mostra os três; quem decide de verdade é o servidor ao registrar o pedido. */
export const enabledMethods = (value: PaymentFacts | null | undefined): CheckoutPaymentMethod[] => CHECKOUT_PAYMENT_METHODS.filter((method) => !value?.disabledMethods.includes(method));
const METHOD_WORDS: Record<CheckoutPaymentMethod, string> = { pix: "Pix", dinheiro: "dinheiro", cartao: "cartão na entrega" };
export function paymentLine(value: PaymentFacts | null | undefined): string {
  const on = enabledMethods(value);
  const words = (["pix", "dinheiro", "cartao"] as const).filter((method) => on.includes(method)).map((method) => METHOD_WORDS[method]);
  return words.length > 1 ? `Aqui dá pra pagar com ${words.slice(0, -1).join(", ")} ou ${words[words.length - 1]}.` : `Hoje o pedido pelo Site é pago com ${words[0]}.`;
}

/** Só o que vale hoje; desativado é o mesmo que não informado. */
export const activeFacts = (value: PaymentFacts, category?: FactCategory) => value.facts.filter((fact) => fact.status !== "disabled" && (!category || fact.category === category));
export const mentionedFacts = (value: PaymentFacts, question: string) => {
  const said = ` ${plainFact(question)} `;
  return activeFacts(value).filter((fact) => said.includes(` ${plainFact(fact.name)} `));
};

const list = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0] ?? "";
const note = (fact: PaymentFact) => fact.note ? ` ${fact.note.replace(/[.!?]*$/, ".")}` : "";

/** Uma frase por fato citado. "Não aceitamos" só quando está registrado assim. */
export const factSentence = (fact: PaymentFact) => fact.category === "condition" ? `${fact.name}.${note(fact)}`
  : `${fact.status === "accepted" ? `Aceitamos ${fact.name}.` : `Não aceitamos ${fact.name}.`}${note(fact)}`;

/** Resumo de uma categoria; vazio quando nada foi informado. */
export function categorySentence(value: PaymentFacts, category: "brand" | "voucher" | "modality"): string {
  const facts = activeFacts(value, category);
  const yes = facts.filter((fact) => fact.status === "accepted"), no = facts.filter((fact) => fact.status === "refused");
  const label = category === "brand" ? "Bandeiras aceitas" : category === "voucher" ? "Vales aceitos" : "Também dá pra pagar com";
  return [yes.length ? `${label}: ${list(yes.map((fact) => fact.name))}.` : "", no.length ? `Não aceitamos ${list(no.map((fact) => fact.name))}.` : ""].filter(Boolean).join(" ");
}
