/** Pedido falado sobre um combo ("bacon em dois lanches", "sem cebola no terceiro", "tira o bacon daquele último").
 * Só lê o que o cadastro do combo permite e muda pela mesma autoridade do cardápio (`comboPlacement`).
 * O que não der para entender com segurança vira pergunta; nada é adivinhado. */
import type { ComboUnit } from "@/lib/comboRemovals";
import { eligibleUnits, portionsOn, setPortions, type ComboChoice } from "@/lib/comboPlacement";

type Named = { id: string; name: string };
export type ComboSpeech = { choice: ComboChoice; touched: number[]; done: string[]; problems: string[] };

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const singular = (text: string) => text.replace(/(\w{2,}[rz])es\b/g, "$1").replace(/(\w{3,})s\b/g, "$1");
const NUMBERS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const ORDINALS = ["primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "setimo", "oitavo", "nono", "decimo"];
const numberOf = (word: string) => NUMBERS[word] ?? (/^\d{1,2}$/.test(word) ? Number(word) : 0);
const AMOUNT = "(\\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)";

/** Item citado: o nome inteiro primeiro; senão uma palavra dele que não sirva a outro. */
function named<T extends Named>(clause: string, list: readonly T[]): T | null {
  const text = ` ${singular(clause)} `, key = (value: string) => singular(plain(value));
  const full = list.filter((item) => text.includes(` ${key(item.name)} `)).sort((a, b) => b.name.length - a.name.length);
  if (full.length) return full[0];
  const partial = list.filter((item) => key(item.name).split(" ").some((word) => word.length > 2 && !/\d/.test(word) && text.includes(` ${word} `)));
  return partial.length === 1 ? partial[0] : null;
}

/** Lanches apontados pela frase. Vazio quando ela não aponta nenhum. */
function targetsOf(clause: string, units: readonly ComboUnit[], last: readonly number[]): number[] {
  if (/\b(todos|todas|cada)\b/.test(clause)) return units.map((unit) => unit.unit);
  if (/\b(daquele|naquele|nesse|desse|neste|deste)\b|\bmesmo lanche\b/.test(clause) && last.length) return [last[last.length - 1]];
  const picked = new Set<number>();
  ORDINALS.forEach((word, index) => { if (new RegExp(`\\b${word}\\b`).test(clause) && index < units.length) picked.add(index + 1); });
  if (/\bultimo\b/.test(clause)) picked.add(units.length);
  for (const match of clause.matchAll(/\blanches? (\d{1,2}(?: (?:e )?\d{1,2})*)\b/g))
    for (const value of match[1].split(/\D+/)) { const unit = Number(value); if (unit >= 1 && unit <= units.length) picked.add(unit); }
  if (picked.size) return [...picked];
  const byName = units.filter((unit) => new RegExp(`\\b(?:no|nos|na|nas|so o|so os)\\s+(?:lanches? )?${plain(unit.name)}s?\\b`).test(clause));
  return byName.map((unit) => unit.unit);
}

export function readComboSpeech(text: string, units: readonly ComboUnit[], addons: readonly Named[], start: ComboChoice, max: number, lastTouched: readonly number[] = []): ComboSpeech {
  let choice = start, last = [...lastTouched];
  const done: string[] = [], problems: string[] = [], touched = new Set<number>();
  const removable = units.flatMap((unit) => unit.removable.map((item) => ({ id: item.id, name: item.label })));
  const clauses = text.split(/[.;,!?]+|\b(?:mas|depois)\b|\s+e\s+(?=(?:sem|coloca|poe|bota|adiciona|tira|retira|deixa)\b)/i).map((part) => plain(part ?? "")).filter(Boolean);
  for (const clause of clauses) {
    // "deixa os outros normais": volta à receita tudo que não foi citado nesta conversa.
    if (/\b(outros|demais|resto)\b.*\b(normal|normais|original|originais|como vem|como esta)\b/.test(clause)) {
      const keep = new Set([...touched, ...last]);
      if (!keep.size) { problems.push("Diga primeiro qual lanche muda; os outros ficam como vêm."); continue; }
      for (const unit of units.filter((item) => !keep.has(item.unit))) {
        for (const addon of addons) if (portionsOn(choice.keys, unit.unit, addon.id)) choice = setPortions(units, choice, unit.unit, addon.id, 0, max) ?? choice;
        choice = { ...choice, keys: choice.keys.filter((key) => !key.startsWith(`${unit.unit}:`)) };
      }
      done.push("os outros ficam como vêm");
      continue;
    }
    const removing = /\b(sem|tira|tirar|retira|retirar|remove|remover)\b/.test(clause);
    const extra = named(clause, addons), base = removing ? named(clause, removable) : null;
    // "Sem cebola" fala da receita, mesmo que exista um adicional de cebola; só vale o adicional se algum lanche o leva.
    const addon = extra && base && (/\bsem\b/.test(clause) || !units.some((unit) => portionsOn(choice.keys, unit.unit, extra.id))) ? null : extra;
    const ingredient = addon ? null : base;
    if (/\bsem\b/.test(clause) && addon && !base && !units.some((unit) => portionsOn(choice.keys, unit.unit, addon.id))) {
      problems.push(`Este combo não lista ${addon.name.toLocaleLowerCase("pt-BR")} como retirada. Anote no recado para a equipe conferir.`);
      continue;
    }
    if (!addon && !ingredient) { problems.push(`Não reconheci o que mudar em "${clause}".`); continue; }
    let targets = targetsOf(clause, units, last);
    const spread = clause.match(new RegExp(`\\b(?:em|nos?|para) ${AMOUNT}(?: dos| das)?(?: ${AMOUNT})? lanches?\\b`)) ?? clause.match(new RegExp(`\\bem ${AMOUNT} d[oe]s\\b`));
    const accepts = units.filter((unit) => addon ? eligibleUnits([unit], addon.id).length : unit.removable.some((item) => item.id === ingredient!.id));
    if (!targets.length && spread) {
      const wanted = numberOf(spread[1]);
      const free = accepts.filter((unit) => !addon || !portionsOn(choice.keys, unit.unit, addon.id));
      if (wanted > free.length) { problems.push(`Só ${free.length} lanches deste combo aceitam essa mudança.`); continue; }
      targets = free.slice(0, wanted).map((unit) => unit.unit);
    }
    // Tirar um adicional sem dizer de onde: de todos que o levam.
    if (!targets.length && removing && addon) targets = units.filter((unit) => portionsOn(choice.keys, unit.unit, addon.id)).map((unit) => unit.unit);
    if (removing && addon) {
      // Só se tira de quem leva; "daquele último" é o último que leva.
      const having = units.filter((unit) => portionsOn(choice.keys, unit.unit, addon.id)).map((unit) => unit.unit);
      if (/\b(daquele|naquele)\b/.test(clause) && having.length && !targets.some((unit) => having.includes(unit))) targets = [having[having.length - 1]];
      else if (targets.length && !targets.some((unit) => having.includes(unit))) { problems.push(`${targets.length > 1 ? "Esses lanches não levam" : "Esse lanche não leva"} ${addon.name.toLocaleLowerCase("pt-BR")}.`); continue; }
      else targets = targets.filter((unit) => having.includes(unit));
      if (!targets.length) { problems.push(`Nenhum lanche leva ${addon.name.toLocaleLowerCase("pt-BR")}.`); continue; }
    }
    const label = addon ? addon.name.toLocaleLowerCase("pt-BR") : ingredient!.name.toLocaleLowerCase("pt-BR");
    if (!targets.length) { problems.push(`Em qual lanche vai ${removing ? "a retirada de " : ""}${label}?`); continue; }
    const allowed = targets.filter((unit) => accepts.some((item) => item.unit === unit));
    if (!allowed.length) { problems.push(`Esse lanche não aceita ${removing ? "tirar " : ""}${label}.`); continue; }
    const amount = clause.match(new RegExp(`\\b${AMOUNT} (?:porcao|porcoes|doses?|vezes)\\b`))?.[1]
      ?? (addon ? clause.match(new RegExp(`\\b${AMOUNT} (?:de )?${plain(addon.name).split(" ")[0]}`))?.[1] : undefined);
    let next: ComboChoice | null = choice;
    for (const unit of allowed) {
      if (!next) break;
      if (addon) next = setPortions(units, next, unit, addon.id, removing ? 0 : amount ? numberOf(amount) : Math.max(1, portionsOn(next.keys, unit, addon.id)), max);
      else next = { ...next, keys: [...next.keys.filter((key) => key !== `${unit}:${ingredient!.id}`), `${unit}:${ingredient!.id}`] };
    }
    if (!next) { problems.push("Passa do limite de adicionais deste combo. Nada mudou nesse pedido."); continue; }
    choice = next;
    allowed.forEach((unit) => touched.add(unit));
    last = allowed;
    const where = allowed.length === units.length ? "em todos" : `${allowed.length > 1 ? "nos lanches" : "no lanche"} ${allowed.join(", ").replace(/, (\d+)$/, " e $1")}`;
    done.push(`${removing ? (addon ? "tirei " : "sem ") : ""}${!removing && amount && numberOf(amount) > 1 ? `${numberOf(amount)}× ` : ""}${label} ${where}`);
  }
  return { choice, touched: touched.size ? [...touched] : last, done, problems };
}
