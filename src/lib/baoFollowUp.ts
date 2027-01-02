/** Bão — continuidade natural: entende fala curta, abreviação, correção e referência ao que acabou de ser mostrado,
 * sem exigir "Nova conversa". Módulo puro: não consulta, não grava e não decide nada comercial. */

/** Abreviações e erros comuns de conversa. A ordem importa: expressões antes de palavras soltas. */
const SPEECH: [RegExp, string][] = [
  // Chamamento antes do pedido ("eae, tem uai?") não é parte dele.
  [/^\s*(?:(?:eae|e a[ií]|opa|oie?|ol[aá]|salve|mano|cara|chefe|amigo)\b[\s,!.]*)+(?=\p{L})/iu, ""],
  [/\bqro\b/gi, "quero"], [/\bc\/\s*/gi, "com "], [/\bvcs\b/gi, "vocês"], [/\bcoquinha\b/gi, "coca"], [/\bsomos em\b/gi, "somos"],
  [/(\d)\s*(?:contos?|pilas?|paus)\b/gi, "$1 reais"], [/\b(?:qnt|qnto)\s+(?=(?:é|e|t[aá]|custa|fica|sai)(?!\p{L}))/giu, "quanto "],
  [/\bsem (?:a )?salada\b/gi, "sem alface e sem tomate"],
  [/\b(na vdd|na verdade|alias|aliás|entao|então|ah|hum)\b[,\s]*/gi, ""],
  [/\boq\b/gi, "o que"], [/\b(qto|qnto)\b/gi, "quanto"], [/\bqnt\b/gi, "quantos"], [/\bvc\b/gi, "você"], [/\bpq\b/gi, "porque"],
  [/\b(tb|tbm)\b/gi, "também"], [/\bn sei\b/gi, "não sei"], [/\blan[xs]h?es?\b/gi, "lanche"], [/\bhamburge?r\b/gi, "hambúrguer"],
  [/^\s*pode ser\s+(?=com|sem)/i, ""],
  // "muito caro" pede algo mais em conta (não o mais caro); "quero tirar o tomate" é o mesmo que "sem tomate".
  [/^\s*(?:(?:t[aá]|est[aá]|achei)\s+)?(?:muito\s+)?caro(?:\s+demais)?\s*[!.]*$/i, "mais barato"],
  [/^\s*(?:eu\s+)?(?:(?:quero|queria)\s+)?(?:tirar?|retirar?)\s+(?:o|a|os|as)\s+(?!limite|or[cç]amento)([a-zà-ú]{3,})\s*[!.]*$/i, "sem $1"],
  // "muda pra 2 pessoas", "troca para 4": é correção de quantidade, não um ingrediente.
  [/^\s*(muda|mudar|troca|trocar)\s+(pra|para)\s+/i, "para "],
];
export function normalizeBaoSpeech(text: string): string {
  const fixed = SPEECH.reduce((value, [from, to]) => value.replace(from, to), String(text ?? "")).replace(/\s+/g, " ").trim();
  return fixed || String(text ?? "").trim();
}

import { DROP_BUDGET } from "@/lib/baoPeople";
const plain = (text: string) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9$]+/g, " ").trim();

export type BaoFollowUp =
  /** Pergunta sobre "esse/ele": precisa do item que acabou de ser mostrado. */
  | { type: "referent"; ask: "price" | "composition" | "ingredient" | "take"; term?: string }
  | { type: "dropBudget" }
  /** "qual desses é mais em conta?": escolhe entre o que está na tela, sem nova busca. */
  | { type: "cheapest" }
  /** "sem cebola nele" ou "sem presunto e queijo nele": ajuste do item mostrado. */
  | { type: "without"; term: string; terms?: string[] }
  | { type: "expensive" }
  | { type: "yes" }
  | { type: "no" }
  | { type: "lost" }
  | null;

export function parseBaoFollowUp(text: string): BaoFollowUp {
  const said = plain(text);
  if (!said) return null;
  if (/^(sim|s|isso|pode|pode ser|quero|quero sim|claro|bora|manda|ok|blz|beleza)$/.test(said)) return { type: "yes" };
  if (/^(nao|n|nao quero|agora nao|nenhum|nenhuma|deixa|deixa pra la)$/.test(said)) return { type: "no" };
  if (DROP_BUDGET.test(said) || /^sem (o |esse )?orcamento/.test(said)) return { type: "dropBudget" };
  if (/^(o |a )?mais car[oa]s?$/.test(said)) return { type: "expensive" };
  if (/\b(desses|dessas|deles|delas|dos dois|das duas|dos tres)\b/.test(said) && /\b(mais barat\w+|mais em conta)\b/.test(said)) return { type: "cheapest" };
  const without = /^(?:e )?(?:pode )?(?:tirar?|sem) (?:o |a |os |as )?(.+?) (?:nele|nela|dele|dela|desse|dessa|nesse|nessa)$/.exec(said);
  if (without) {
    const terms = without[1]
      .split(/\s*(?:,| e | sem | tira\w* | remove\w* | retir\w* )\s*/)
      .map((part) => part.replace(/^(?:o|a|os|as|nem)\s+/g, "").trim())
      .filter((part) => /^[a-z]{3,}$/.test(part) && !/^(?:nele|nela|dele|dela|desse|dessa|nesse|nessa|isso|mais|menos|tudo)$/.test(part));
    const uniqueTerms = [...new Set(terms)];
    if (uniqueTerms.length) return { type: "without", term: uniqueTerms[0], ...(uniqueTerms.length > 1 ? { terms: uniqueTerms } : {}) };
  }
  if (/^(?:bota|coloca|poe|joga|manda)(?: isso| esse| essa| ele| ela)? na (?:sacola|sacolinha|cesta)$/.test(said)) return { type: "referent", ask: "take" };
  if (/\b(nao sei|fome|me ajuda|me indica|o que (voce )?(recomenda|indica|sugere)|o que (eu )?(peco|pego)|tanto faz)\b/.test(said) && said.split(" ").length <= 8) return { type: "lost" };
  if (/^(quanto (e|custa|fica|ta|sai)|qual (o )?(preco|valor))( (esse|essa|ele|ela|isso))?$/.test(said) || /^(e )?(esse|essa|ele|ela) (custa quanto|quanto custa|quanto e|quanto fica)$/.test(said)) return { type: "referent", ask: "price" };
  if (/^(o que (vem|tem|leva|vai) (nele|nela|nesse|nessa|nisso|ai)|(esse|essa|ele|ela) (vem com o que|leva o que|tem o que)|(quais )?(os )?ingredientes( dele| dela| desse| dessa)?)$/.test(said)) return { type: "referent", ask: "composition" };
  const has = /^(?:e )?(?:esse|essa|ele|ela) (?:tem|vem com|leva) ([a-z]{3,})$/.exec(said) ?? /^(?:tem|vem com|leva) ([a-z]{3,}) (?:nele|nela|nesse|nessa)$/.exec(said);
  if (has) return { type: "referent", ask: "ingredient", term: has[1] };
  if (/^(quero|vou querer|me ve|manda|pode ser|fico com|gostei d)[a-z ]{0,6}\b(esse|essa|ele|ela|desse|dessa)$/.test(said)) return { type: "referent", ask: "take" };
  return null;
}

/** "quero o Uai", "me vê um Trem": o nome pedido, para conferir se é exatamente um item do cardápio. */
export function parseBaoPick(text: string): string | null {
  const match = /^(?:eu )?(?:quero|queria|vou querer|me ve|me manda|manda|pode ser|fico com)\s+(?:(?:o|a|um|uma)\s+)?(.+)$/.exec(plain(text));
  const subject = match?.[1]?.trim();
  return subject && !/^\d/.test(subject) && subject.split(" ").length <= 4 ? subject : null;
}
