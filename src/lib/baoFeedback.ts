/** Escuta do cliente (prancha ER24/25): reconhece elogio, sugestão e reclamação por regras. Guarda-se só o tipo e,
 * quando citado, o nome de um item do cardápio — nunca a frase. Não altera preço, cardápio ou política. */
export type BaoFeedbackKind = "elogio" | "sugestao" | "reclamacao";
export type BaoFeedback = { kind: BaoFeedbackKind; subject: string };
export const FEEDBACK_KEY = /^(elogio|sugestao|reclamacao):[a-z0-9 ]{3,32}$/;

const plain = (value: string) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const COMPLAINT = /\b(demorou (?:muito|demais)|(?:veio|chegou|estava|tava) (?:errad\w*|fri[oa]|faltando|ruim|queimad\w*|cru[oa]?|revirad\w*)|esqueceram|nao veio|pessim\w*|horrivel|decepcion\w*|reclama\w*|nao gostei)\b/;
const SUGGESTION = /\b(?:podia|podiam|poderia|poderiam|deveria|deveriam) (?:ter|colocar|fazer|vender|oferecer|aceitar|abrir|criar)\b|\b(?:sugiro|sugestao|seria (?:legal|bom|otimo) (?:se|ter))\b/;
const PRAISE = /\b(adorei|amei|maravilhos\w*|delicios\w*|muito (?:bom|boa|gostos\w*)|otim[oa]|excelente|parabens|gostei (?:muito|demais)|top demais|bom demais)\b/;

export function classifyBaoFeedback(text: string, names: readonly string[] = []): BaoFeedback | null {
  if (/\?\s*$/.test(String(text ?? ""))) return null;
  const said = plain(String(text ?? "").slice(0, 240));
  const kind = COMPLAINT.test(said) ? "reclamacao" : SUGGESTION.test(said) ? "sugestao" : PRAISE.test(said) && !/\b(quero|qual|tem)\b/.test(said) ? "elogio" : null;
  if (!kind) return null;
  const subject = names.map(plain).filter((name) => name.length >= 3 && ` ${said} `.includes(` ${name} `)).sort((a, b) => b.length - a.length)[0] ?? "";
  return { kind, subject: subject.slice(0, 32) };
}
export const feedbackKey = (feedback: BaoFeedback) => `${feedback.kind}:${feedback.subject.length >= 3 ? feedback.subject : "geral"}`;
export const BAO_FEEDBACK_REPLY: Record<BaoFeedbackKind, string> = {
  elogio: "Que bom ouvir isso! Vou contar como elogio para a equipe.",
  sugestao: "Boa ideia. Vou contar como sugestão para a equipe avaliar.",
  reclamacao: "Poxa, sinto muito. Para a equipe resolver o seu caso, fale direto com a gente.",
};
