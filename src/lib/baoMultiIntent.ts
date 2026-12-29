/** Uma mensagem com vários pedidos ("cadê meu pedido? e quero um combo pra 4 até 100") é respondida por partes, sem descartar nenhum. */
import { parseBaoOrderQuestion } from "@/lib/baoOrderStatus";
import { classifyBaoService } from "@/lib/baoService";
import { isBaoCouponQuestion, isBaoDeliveryQuestion } from "@/lib/baoConversation";
import { isBaoRestatement, plainSpeech, speakBao } from "@/lib/baoPeople";

const BOUNDARY = /(?<=[?!;])\s+|(?<=\.)\s+(?=\D)|[,]?\s+(?:e tamb[eé]m|e ainda|al[eé]m disso)\s+|(?:,\s*(?:e\s+)?|\s+e\s+)(?=(?:cad[eê]|onde|quanto|qual|quais|quero|queria|queremos|tem\s|meu pedido|meu pix|meu pagamento|a (?:taxa|entrega)|(?:voc[eê]s\s+|vcs\s+)?entrega(?:m|is)?|(?:voc[eê]s\s+|vcs\s+)?aceit[a-z]+|posso pagar|d[aá] pr[ao] pagar)(?![a-zà-ú]))/i;

/** Assunto de um trecho; vazio quando ele só completa o anterior ("até 100 reais"). */
function subject(part: string): string {
  const said = plainSpeech(part);
  if (parseBaoOrderQuestion(part)) return "order";
  if (/\b(?:entrega|frete)\b/.test(said) && /\b(?:quanto|taxa|valor|preco|tem|fazem|frete)\b/.test(said) && !/\b(?:combos?|lanches?)\b/.test(said)) return "delivery";
  if (/\b(?:horario|que horas|aberto|abre|fecha)\b/.test(said)) return "hours";
  if (/\b(?:combos?|lanches?|somos \d|quero|queria|queremos|sugere|sugestao|indica|quanto (?:custa|sai|e) (?:o|a|um|uma))\b/.test(said) && !isBaoDeliveryQuestion(part)) return "shop";
  if (isBaoRestatement(speakBao(part))) return "shop";
  if (isBaoDeliveryQuestion(part)) return "delivery";
  if (isBaoCouponQuestion(part)) return "coupon";
  return classifyBaoService(part) ?? "";
}

export function splitBaoIntents(text: string): string[] {
  const parts: { text: string; subject: string }[] = [];
  for (const piece of String(text ?? "").split(BOUNDARY).map((entry) => entry?.trim()).filter(Boolean) as string[]) {
    const found = subject(piece), last = parts[parts.length - 1];
    if (last && (!found || found === last.subject || !last.subject)) { last.text = `${last.text} ${piece}`; last.subject ||= found; }
    else parts.push({ text: piece, subject: found });
  }
  return parts.length > 1 ? parts.slice(0, 4).map((part) => part.text) : [String(text ?? "").trim()];
}
