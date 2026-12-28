/** Leitura de "para quantas pessoas" sem carregar o motor de conversa: a página inicial usa só isto. */
export const MAX_UNITS = 30;

/** Palavra grudada no número ("somos2", "teto38", "às21h") é lida como duas. */
export const unglueNumbers = (value: unknown) => String(value ?? "").replace(/(\p{L}{2,})(?=\d)/gu, "$1 ");

export const plainSpeech = (value: unknown) => unglueNumbers(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/r\$\s*/g, " rs ").replace(/(\d),(\d)/g, "$1.$2").replace(/[^a-z0-9.]+/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();

const NUMBERS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
export const numberOf = (word: string | undefined) => (word === undefined ? null : /^\d{1,2}$/.test(word) ? Number(word) : NUMBERS[word] ?? null);
export function readBaoPeople(text: string): number | null {
  const said = plainSpeech(text);
  const match = /\b(?:somos|para|pra|em)\s+(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?=\s+(?:pessoas?|amigos?|adultos?)\b|\s*$|\s+(?:e|um|uma|mas|so)\b)/.exec(said)
    ?? /\b(\d{1,2}|uma?|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:pessoas|amigos|adultos)\b/.exec(said);
  const value = numberOf(match?.[1]);
  return value && value >= 1 && value <= MAX_UNITS ? value : null;
}

const COUNT = "(\\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)";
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
  if (/\b(?:so (?:pra|para) mim|e so eu|somente eu)\b(?! e)/.test(said)) return 1;
  for (const pattern of CORRECTIONS) {
    const match = pattern.exec(said);
    if (!match) continue;
    // "4 não, 2" vale o segundo número; "não somos 4, somos 2" também.
    const value = numberOf(match[match.length - 1]);
    if (value && value >= 1 && value <= MAX_UNITS) return value;
  }
  return null;
}
