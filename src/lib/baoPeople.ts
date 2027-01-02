/** Leitura de "para quantas pessoas" sem carregar o motor de conversa: a página inicial usa só isto. */
export const MAX_UNITS = 30;

/** Palavra grudada no número ("somos2", "teto38", "às21h") é lida como duas. */
export const unglueNumbers = (value: unknown) => String(value ?? "").replace(/(\p{L}{2,})(?=\d)/gu, "$1 ");

export const plainSpeech = (value: unknown) => unglueNumbers(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/r\$\s*/g, " rs ").replace(/(\d),(\d)/g, "$1.$2").replace(/[^a-z0-9.]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();

const NUMBERS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
export const numberOf = (word: string | undefined) => (word === undefined ? null : /^\d{1,2}$/.test(word) ? Number(word) : NUMBERS[word] ?? null);
const COUNT = "(\\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)";
/** Grupo dito por composição ("eu, minha esposa e 2 crianças", "um casal e dois filhos"): soma quem foi citado.
 * "Combo casal" é nome de produto, não contagem. */
function readHousehold(said: string): number | null {
  if (/\bcombos? (?:de |para |pra )?casal\b/.test(said)) return null;
  if (!/\b(eu|casal|criancas?|mais (?:\d{1,2}|um|uma|dois|duas|tres|quatro)(?: pessoas?)?$)/.test(said)) return null;
  let total = 0, parts = 0;
  const add = (value: number) => { total += value; parts += 1; };
  if (/\beu\b/.test(said)) add(1);
  if (/\bcasal\b/.test(said)) add(2);
  for (const match of said.matchAll(new RegExp(`\\b(?:minha|meu) (?:esposa|esposo|mulher|marido|namorad[ao]|parceir[ao]|amig[ao]|filh[ao]|mae|pai|irma|irmao)\\b`, "g"))) if (match) add(1);
  for (const match of said.matchAll(new RegExp(`\\b${COUNT}\\s+(?:(?:meus|minhas)\\s+)?(?:criancas?|filh[ao]s?|amig[ao]s|adultos?|pessoas|irmaos)\\b`, "g"))) add(numberOf(match[1]) ?? 0);
  const more = new RegExp(`\\beu e mais ${COUNT}\\b`).exec(said);
  if (more) add(numberOf(more[1]) ?? 0);
  return parts >= 2 || (parts === 1 && /\bcasal\b/.test(said)) ? total : null;
}
/** "Chegou mais um", "vai uma a menos": muda o que já tinha sido dito. */
export function readBaoPeopleDelta(text: string): number | null {
  const said = plainSpeech(text);
  const more = new RegExp(`^(?:(?:chegou|chegaram|vem|vai vir|agora|e|somos|tem)\\s+)*mais\\s+${COUNT}(?:\\s+(?:pessoas?|amig[ao]s?|criancas?|adultos?))?$`).exec(said);
  if (more) return numberOf(more[1]);
  const less = new RegExp(`\\b${COUNT}(?:\\s+(?:pessoas?|amig[ao]s?))?\\s+a menos$`).exec(said);
  return less ? -(numberOf(less[1]) ?? 0) : null;
}
export function readBaoPeople(text: string): number | null {
  const said = plainSpeech(text);
  const household = readHousehold(said);
  if (household && household <= MAX_UNITS) return household;
  const match = /\b(?:somos|para|pra|em)\s+(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?=\s+(?:pessoas?|amigos?|adultos?)\b|\s*$|\s+(?:e|um|uma|mas|so)\b)/.exec(said)
    ?? /\b(\d{1,2}|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:pessoas|amigos|adultos)\b/.exec(said);
  const value = numberOf(match?.[1]);
  return value && value >= 1 && value <= MAX_UNITS ? value : null;
}

const LEAD = "(?:(?:nao|na verdade|na vdd|quer dizer|errei|corrigindo|corrige|melhor|agora|entao|ops|desculpa|ah|oh|so|somos|sao|seremos|vamos ser|muda|mudar|troca|trocar|para|pra|em|e|de)\\s+)*";
const TAIL = "(?:\\s+(?:pessoas?|adultos?|amigos?))?(?:\\s+(?:na verdade|na vdd|mesmo|agora|so|apenas|no total|gente|e nao \\S+|nao \\S+))*";
const CORRECTIONS = [
  new RegExp(`^(?:nao\\s+(?:somos\\s+|sao\\s+)?${COUNT}\\s+(?:(?:pessoas?|e)\\s+)*(?:somos\\s+|sao\\s+)?)${COUNT}${TAIL}$`),
  new RegExp(`^${COUNT}\\s+nao\\s+${COUNT}${TAIL}$`),
  new RegExp(`^${LEAD}${COUNT}${TAIL}$`),
];
/** Correção de quantas pessoas, para quando o número já foi dito antes: "são só 2", "errei, somos dois", "4 não, 2",
 * "é só pra mim e minha esposa". Número solto não vale ("2" pode ser quantidade de item). */
export function readBaoPeopleCorrection(text: string): number | null {
  const said = plainSpeech(text);
  if (!said || /^(?:\d{1,2}|um|uma|dois|duas)$/.test(said)) return null;
  if (/\b(?:eu e (?:a |o )?(?:minha|meu) (?:esposa|esposo|mulher|marido|namorada|namorado|parceira|parceiro|amiga|amigo|filha|filho|mae|pai)|(?:pra|para) mim e (?:pra |para )?(?:a |o )?(?:minha|meu) \w+)\b/.test(said) && !/\b(?:filhos|filhas|amigos|amigas)\b/.test(said)) return 2;
  if (/\b(?:so (?:pra|para) mim|e so eu|somente eu|agora so eu|se for so eu|vai ser so eu)\b(?! e)/.test(said) || said === "so eu") return 1;
  for (const pattern of CORRECTIONS) {
    const match = pattern.exec(said);
    if (!match) continue;
    // "4 não, 2" vale o segundo número; "não somos 4, somos 2" também.
    const value = numberOf(match[match.length - 1]);
    if (value && value >= 1 && value <= MAX_UNITS) return value;
  }
  return null;
}

/** Desistir do limite de valor: a mesma leitura na conversa, no pedido montado e nas continuações. */
/** Os jeitos de mandar retirar uma condição; vale para orçamento, combo, bebida e ingrediente. */
export const DROP_VERB = "(?:tir(?:a|e|ar|ou)|remov(?:a|e|er)|retir(?:a|e|ar)|esquec(?:a|e|er)|desconsider(?:a|e|ar)|ignor(?:a|e|ar)|liber(?:a|e|ar))";
export const DROP_BUDGET = new RegExp(`\\b(sem (?:o )?(?:limite|teto)|${DROP_VERB} (?:o |esse |este |meu )?(?:limite|teto|orcamento|valor|preco)|nao (?:quero|tem|precisa de) (?:mais )?limite|qualquer (?:preco|valor)|nao importa o (?:preco|valor)|tanto faz o (?:preco|valor)|pode passar (?:disso|do limite|do valor))\\b`);

const TENS: Record<string, number> = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, cinquentinha: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100 };
const UNITS: Record<string, number> = { um: 1, dois: 2, tres: 3, "três": 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
/** Dinheiro dito como se fala ("cinquenta", "40 conto", "não tenho mais que 35") vira a forma que as leituras entendem. */
export function speakMoney(text: string): string {
  return String(text ?? "")
    .replace(/(?<![\p{L}])(vinte|trinta|quarenta|cinquenta|cinquentinha|sessenta|setenta|oitenta|noventa|cem|cento)(?: e (vinte|trinta|quarenta|cinquenta|um|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)(?![\p{L}]))?(?![\p{L}])/giu,
      (_, ten: string, rest?: string) => String(TENS[ten.toLowerCase()] + (rest ? TENS[rest.toLowerCase()] ?? UNITS[rest.toLowerCase()] ?? 0 : 0)))
    .replace(/(\d)\s*(?:conto|contos|pila|pilas|paus|mangos)\b/gi, "$1 reais")
    .replace(/\bn[aã]o (?:tenho|temos|posso gastar|podemos gastar) mais (?:do )?que\b/gi, "até")
    .replace(/\bn[aã]o (?:pode |quero que )?(?:passar?|passe) (?:de|dos)\b/gi, "até");
}
/** "Aumenta 10 reais", "pode subir mais 5", "diminui 8": soma ou tira do limite já dito. "Aumenta para 90" não é variação. */
export function readBaoBudgetDelta(text: string): number | null {
  const said = plainSpeech(speakMoney(text));
  const match = /\b(aumenta|aumentar|aumente|sobe|subir|acrescenta|acrescentar|diminui|diminuir|abaixa|abaixar|baixa|baixar|reduz|reduzir)\b(?: (?:o |esse )?(?:limite|orcamento|valor|teto))?(?: em)?(?: mais)?(?: uns| umas)? (?:rs )?(\d{1,3}(?:\.\d{1,2})?)(?: reais)?(?! (?:pessoas?|lanches?|combos?))\b/.exec(said);
  if (!match) return null;
  return /^(dimin|abaix|baix|reduz)/.test(match[1]) ? -Number(match[2]) : Number(match[2]);
}

const INGREDIENT = "(?:queijo|presunto|bacon|cebola|tomate|alface|ovo|milho|salsicha|calabresa|maionese|molho|picles|mussarela|cheddar|catupiry|frango|pimenta)s?";
const LIST = new RegExp(`\\b(sem|tira|tirar|nem)\\s+((?:o\\s+|a\\s+)?${INGREDIENT})((?:\\s*,?\\s+(?:e\\s+|nem\\s+)?(?:o\\s+|a\\s+)?${INGREDIENT}(?![\\p{L}]))+)`, "giu");
/** A fala como se diz: dinheiro por extenso ou gíria, "nada de X" e lista de retiradas sem vírgula. */
export function speakBao(text: string): string {
  return speakMoney(text).replace(/\bnada de\b/gi, "sem").replace(LIST, (_, verb: string, first: string, rest: string) =>
    `${verb} ${first}${rest.split(/\s*,\s*|\s+/).filter((word) => word && !/^(e|nem|o|a)$/i.test(word)).map((word) => ` e ${word}`).join("")}`);
}
/** Quantas pessoas, corrigido no meio de uma frase maior ("correção 2, teto 38…", "são 2 e o teto é 38"). */
export function readBaoInlinePeople(text: string): number | null {
  const match = new RegExp(`\\b(?:correcao|corrigindo|corrige|errei|na verdade|na vdd|quer dizer|somos|sao|seremos)\\s+(?:(?:somos|sao|e|so)\\s+)?${COUNT}\\b(?!\\.\\d)(?!\\s*(?:reais|real|conto|lanches?|combos?|cocas?|refri\\w*|sucos?|bebidas?|horas?|h\\b|unidades?|x\\b))`).exec(plainSpeech(text));
  const value = numberOf(match?.[1]);
  return value && value >= 1 && value <= MAX_UNITS ? value : null;
}
/** O grupo foi corrigido junto com o que ele quer (retirada ou bebida): é um pedido novo, não um ajuste da conta anterior. */
export function isBaoRestatement(text: string): boolean {
  return readBaoInlinePeople(text) !== null && /\b(sem|tira\w*|nada de|bebidas?|refri\w*|cocas?|sucos?)\b/.test(plainSpeech(text));
}
