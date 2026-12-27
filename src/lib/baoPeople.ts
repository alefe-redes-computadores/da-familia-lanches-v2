/** Leitura de "para quantas pessoas" sem carregar o motor de conversa: a página inicial usa só isto. */
export const MAX_UNITS = 30;

export const plainSpeech = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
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
