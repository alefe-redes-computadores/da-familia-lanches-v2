/** Autoridade da distribuição de adicionais num combo (cardápio e Bão). Os lanches vêm do cadastro
 * (`comboUnits`); cada porção cobrada é uma entrada em `ids` e sua posição é a chave "lanche:+adicional".
 * Retiradas são "lanche:ingrediente" e nunca são tocadas aqui. */
import { unitAccepts, type ComboUnit } from "@/lib/comboRemovals";

export type ComboChoice = { ids: string[]; keys: string[] };

export const portionsOn = (keys: readonly string[], unit: number, id: string) => keys.filter((key) => key === `${unit}:+${id}`).length;
export const portionsOf = (choice: ComboChoice, id: string) => choice.ids.filter((entry) => entry === id).length;
/** Porções cobradas que ainda não têm lanche (vindas de uma sugestão ou de uma escolha antiga). */
export const loosePortions = (choice: ComboChoice, id: string) => Math.max(0, portionsOf(choice, id) - choice.keys.filter((key) => key.endsWith(`:+${id}`)).length);
export const eligibleUnits = (units: readonly ComboUnit[], id: string) => units.filter((unit) => unitAccepts(unit, id));

/** Deixa `count` porções do adicional naquele lanche. Usa primeiro as porções já cobradas sem lanche;
 * devolve null quando passaria do limite do produto (nada muda pela metade). */
export function setPortions(units: readonly ComboUnit[], choice: ComboChoice, unit: number, id: string, count: number, max: number): ComboChoice | null {
  const target = units.find((item) => item.unit === unit);
  if (!target || !unitAccepts(target, id) || !Number.isInteger(count) || count < 0) return null;
  const change = count - portionsOn(choice.keys, unit, id);
  if (change === 0) return choice;
  if (change > 0) {
    const bought = Math.max(0, change - loosePortions(choice, id));
    if (choice.ids.length + bought > max) return null;
    return { ids: [...choice.ids, ...Array<string>(bought).fill(id)], keys: [...choice.keys, ...Array<string>(change).fill(`${unit}:+${id}`)] };
  }
  let keys = -change, ids = -change;
  return {
    keys: [...choice.keys].reverse().filter((key) => !(key === `${unit}:+${id}` && keys-- > 0)).reverse(),
    ids: [...choice.ids].reverse().filter((entry) => !(entry === id && ids-- > 0)).reverse(),
  };
}

/** Mesma quantidade em cada lanche que aceita o adicional; tudo ou nada. */
export function setEveryUnit(units: readonly ComboUnit[], choice: ComboChoice, id: string, count: number, max: number): ComboChoice | null {
  // Primeiro diminui (libera limite), depois completa.
  const targets = [...eligibleUnits(units, id)].sort((a, b) => portionsOn(choice.keys, b.unit, id) - portionsOn(choice.keys, a.unit, id));
  let next: ComboChoice = choice;
  for (const unit of targets) {
    const result = setPortions(units, next, unit.unit, id, count, max);
    if (!result) return null;
    next = result;
  }
  return next;
}

export function dropLoosePortions(choice: ComboChoice, id: string): ComboChoice {
  let drop = loosePortions(choice, id);
  return { keys: choice.keys, ids: [...choice.ids].reverse().filter((entry) => !(entry === id && drop-- > 0)).reverse() };
}

const words = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];

/** O que o Bão acrescenta: os quadros já mostram quem leva; ele diz o que não muda. */
export function placementSummary(units: readonly ComboUnit[], choice: ComboChoice): string {
  if (!choice.ids.length || !choice.keys.some((key) => key.includes(":+"))) return "";
  const rest = units.filter((unit) => !choice.keys.some((key) => key.startsWith(`${unit.unit}:`))).length;
  if (!rest) return `Os ${words[units.length] || units.length} lanches vão com alguma mudança. Confira antes de adicionar.`;
  return rest === 1 ? "O outro lanche continua com a composição original." : `Os outros ${words[rest] || rest} lanches continuam com a composição original.`;
}
