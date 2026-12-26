// Divulgação das boas-vindas: controla SÓ a apresentação (para quem, título, texto e período).
// O desconto é do cupom (Central de Cupons): aqui não existe percentual, regra nem cálculo.
import { isEntryOrigin, entryCode, type EntryOrigin } from "@/lib/channelRoutes";

export const WELCOME_AUDIENCES = ["instagram", "whatsapp", "direto", "todos"] as const;
export type WelcomeAudience = (typeof WELCOME_AUDIENCES)[number];
export const AUDIENCE_LABEL: Record<WelcomeAudience, string> = { instagram: "Quem veio do Instagram", whatsapp: "Quem veio do WhatsApp", direto: "Acesso direto", todos: "Todos os visitantes" };

export type WelcomeCampaign = { enabled: boolean; audience: WelcomeAudience; title: string; description: string; startsOn: string; endsOn: string };
export const DEFAULT_WELCOME: WelcomeCampaign = { enabled: true, audience: "instagram", title: "Uai, tem desconto pra você!", description: "", startsOn: "", endsOn: "" };

const text = (value: unknown, max: number, fallback: string) => typeof value === "string" ? value.trim().slice(0, max) : fallback;
const day = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";

export function normalizeWelcome(raw: unknown): WelcomeCampaign {
  const w = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    enabled: w.enabled !== false,
    audience: (WELCOME_AUDIENCES as readonly string[]).includes(String(w.audience)) ? (w.audience as WelcomeAudience) : DEFAULT_WELCOME.audience,
    title: text(w.title, 60, DEFAULT_WELCOME.title) || DEFAULT_WELCOME.title,
    description: text(w.description, 140, ""),
    startsOn: day(w.startsOn),
    endsOn: day(w.endsOn),
  };
}

export const todayInBrazil = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);

/** Origem do visitante a partir do rótulo guardado; sem rótulo conhecido, conta como acesso direto. */
export function visitorOrigin(code: string | null | undefined): EntryOrigin {
  const name = String(code || "").replace(/^canal-de-/, "");
  return isEntryOrigin(name) && entryCode(name) === code ? name : "direto";
}

export function welcomeApplies(campaign: WelcomeCampaign, origin: EntryOrigin, today = todayInBrazil()): boolean {
  if (!campaign.enabled || (campaign.startsOn && today < campaign.startsOn) || (campaign.endsOn && today > campaign.endsOn)) return false;
  return campaign.audience === "todos" || campaign.audience === origin;
}

export type OriginResult = { origin: EntryOrigin; label: string; views: number; orders: number; completed: number; revenue: number };

/** Uma frase do Bão sobre os links próprios — só com o que foi medido; sem dado, ele fica quieto. */
export function originInsight(results: OriginResult[]): string {
  const completed = results.reduce((sum, r) => sum + r.completed, 0);
  if (completed > 0) {
    const top = [...results].sort((a, b) => b.completed - a.completed)[0];
    return `${top.label} trouxe ${top.completed} de ${completed} ${completed === 1 ? "pedido concluído" : "pedidos concluídos"} pelos seus links.`;
  }
  return results.some((r) => r.views > 0) ? "Já houve acessos pelos seus links, mas nenhum pedido concluído ainda." : "";
}
