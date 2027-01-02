/** "Voltando naquele lanche": o Bão retoma o item de que a conversa já falava, sem pedir o nome de novo. */
const flat = (value: string) => ` ${value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

const REFERENCE = /(?:^|\b)(?:voltando|voltar|volta)\s+(?:(?:a|ao|à|no|na|para|pro|pra)\s+)?(?:(?:aquele|aquela|naquele|naquela|o|a)\s+)?(?:(?:lanche|combo|item|produto|assunto)\b)?(?:\s+(?:de antes|que (?:voc[eê]|vc) (?:mostrou|falou)))?[,:]?\s*|\b(?:o |a )?(?:aquele|aquela|naquele|naquela)\s+(?:lanche|combo|item|produto)(?:\s+(?:de antes|que (?:voc[eê]|vc) (?:mostrou|falou)))?/i;
const HISTORY = /\bo que (?:eu )?(?:tinha |havia |j[aá] )?(?:perguntei|perguntado)\b|\bminhas perguntas\b/i;

export const isBaoHistoryAsk = (text: string): boolean => HISTORY.test(text);

/** Último item citado: procura da fala mais recente para a mais antiga. */
export function lastMentionedProduct(turns: ReadonlyArray<{ text: string; price?: { productId: string }; ingredient?: { rows?: ReadonlyArray<{ id: string }> } }>, products: ReadonlyArray<{ id: string; name: string }>): string | null {
  const names = [...products].sort((a, b) => b.name.length - a.name.length);
  for (const turn of [...turns].reverse()) {
    const byId = turn.price?.productId ? products.find((product) => product.id === turn.price!.productId) : undefined;
    const said = flat(turn.text);
    const spoken = names.find((product) => said.includes(flat(product.name)));
    const shown = turn.ingredient?.rows?.length === 1 ? products.find((product) => product.id === turn.ingredient!.rows![0].id) : undefined;
    const found = byId ?? spoken ?? shown;
    if (found) return found.name;
  }
  return null;
}

/** Devolve a pergunta com o item no lugar da referência; null quando não há o que trocar. */
export function recallBaoReference(value: string, lastName: string | null, products: ReadonlyArray<{ name: string }>): string | null {
  const match = REFERENCE.exec(value);
  if (!match) return null;
  const rest = `${value.slice(0, match.index)} ${value.slice(match.index + match[0].length)}`.trim();
  // O nome veio junto ("voltando ao Bitela"): basta tirar o "voltando".
  if (products.some((product) => flat(rest).includes(flat(product.name)))) return rest;
  if (!lastName) return null;
  return `${value.slice(0, match.index)} o ${lastName} ${value.slice(match.index + match[0].length)}`.replace(/\s+/g, " ").trim();
}
