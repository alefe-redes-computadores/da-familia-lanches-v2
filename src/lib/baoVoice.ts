/**
 * Bão Voice — expressões mineiras variadas para a comunicação do Bão.
 * Regras (do mandato de design): a personalidade nunca afeta o conteúdo; mensagens críticas (pagamento, falha,
 * recuperação) saem SEMPRE neutras; evita repetir a frase usada há pouco; a escolha acontece por acontecimento,
 * nunca durante a renderização.
 */
import { chooseVoiceVariant, type VoiceVariant } from "@/lib/one/contextDecision";

export type VoiceMoment = "welcome" | "discovery" | "confirmation" | "farewell" | "invite" | "economy";
export type VoiceSeverity = "info" | "success" | "warning" | "critical";

const VOCABULARY: Record<VoiceMoment, readonly string[]> = {
  welcome: ["Chega mais, pode chegar", "Bem-vindo à Família"],
  discovery: ["Espia só", "Olha esse trem", "Dá uma olhada"],
  confirmation: ["Prontim, tudo certo", "Deu bão"],
  farewell: ["Inté mais, volte sempre", "Bom apetite"],
  invite: ["Bora conferir", "Vem conhecer"],
  economy: ["Compensa demais", "Olha que vantagem"],
};

export type VoiceMemory = { get(): string[]; set(values: string[]): void };
const KEY = "dfl:bao-voice:v1";
const RECENT = 3;

export function browserVoiceMemory(): VoiceMemory {
  return {
    get() { try { const raw = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string").slice(-RECENT) : []; } catch { return []; } },
    set(values) { try { localStorage.setItem(KEY, JSON.stringify(values.slice(-RECENT))); } catch { /* memória local indisponível: apenas não lembra */ } },
  };
}

/** Frase da voz do Bão, ou "" quando a gravidade pede texto neutro (quem chama usa só o conteúdo).
 * Motor único: o sorteio usa o seletor de variantes aprovadas do contexto ONE (determinístico por acontecimento,
 * sem repetir as frases recentes); este módulo só define o vocabulário aprovado e a regra de gravidade. */
export function baoVoice(moment: VoiceMoment, severity: VoiceSeverity = "info", memory?: VoiceMemory, random: () => number = Math.random, eventId?: string): string {
  if (severity === "critical" || severity === "warning") return "";
  const options = VOCABULARY[moment];
  const variants: VoiceVariant[] = options.map((phrase) => ({ id: phrase, eventKind: moment, channel: "site-bao", version: 1, severity: "normal", approved: true, tone: "warm", requiredFacts: [] }));
  const recent = memory ? memory.get() : [];
  const receipt = chooseVoiceVariant(variants, {
    eventId: eventId || `bao-${Math.floor(random() * 1e9)}`, eventKind: moment, channel: "site-bao", severity: "normal",
    facts: new Set<string>(), recentIds: recent.slice(-Math.max(1, options.length - 1)),
  });
  const choice = receipt?.variantId ?? "";
  if (choice) memory?.set([...recent, choice].slice(-RECENT));
  return choice;
}
