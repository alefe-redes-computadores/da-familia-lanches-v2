/**
 * Bão Voice — expressões mineiras variadas para a comunicação do Bão.
 * Regras (do mandato de design): a personalidade nunca afeta o conteúdo; mensagens críticas (pagamento, falha,
 * recuperação) saem SEMPRE neutras; evita repetir a frase usada há pouco; a escolha acontece por acontecimento,
 * nunca durante a renderização.
 */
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

/** Frase da voz do Bão, ou "" quando a gravidade pede texto neutro (quem chama usa só o conteúdo). */
export function baoVoice(moment: VoiceMoment, severity: VoiceSeverity = "info", memory?: VoiceMemory, random: () => number = Math.random): string {
  if (severity === "critical" || severity === "warning") return "";
  const options = VOCABULARY[moment];
  const recent = memory ? memory.get() : [];
  const fresh = options.filter((phrase) => !recent.includes(phrase));
  const pool = fresh.length ? fresh : options.filter((phrase) => phrase !== recent[recent.length - 1]);
  const choice = (pool.length ? pool : options)[Math.min(Math.floor(random() * (pool.length || options.length)), (pool.length || options.length) - 1)];
  memory?.set([...recent, choice].slice(-RECENT));
  return choice;
}
