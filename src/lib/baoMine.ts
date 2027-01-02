/** Bão — o que é do próprio cliente (favoritos, endereços, fidelidade) e o que a loja publicou para o dia a dia
 * (datas especiais, itens em falta). Puro: recebe os fatos prontos e nunca mostra falta de leitura como "não há". */
import { plainSpeech } from "@/lib/baoPlan";
import { ordersUntilReward } from "@/lib/rewardProgress";

export type BaoMine = "favorites" | "addresses" | "reward" | "date" | "soldout";

export function parseBaoMine(text: string): BaoMine | null {
  const said = plainSpeech(text);
  if (/\b(meus? favoritos?|favoritei|o que (eu )?salvei|itens? salvos?|meus salvos)\b/.test(said)) return "favorites";
  if (/\b(meus? enderecos?|enderecos? (salvos?|cadastrados?)|onde (eu )?moro)\b/.test(said) && !/\b(mudar|trocar|alterar|corrigir|errei|errado)\b/.test(said)) return "addresses";
  // "Como funciona a fidelidade?" é a regra da loja; aqui só o andamento da própria pessoa.
  if (/\b(quantos pontos( eu)? (tenho|ja)|meus pontos|minha fidelidade|meu premio|minha recompensa|quanto falta (pra|para) (o )?(meu )?(premio|brinde|recompensa)|falta quanto (pra|para) (ganhar|o premio))\b/.test(said)) return "reward";
  if (/\b(esgotad[oa]s?|em falta|acabou hoje|indisponive(l|is)|nao tem hoje)\b/.test(said)) return "soldout";
  if (specialDate(text) && /\b(abre|abrem|aberto|funciona\w*|fecha|fecham|fechado|horario|atende|atendem)\b/.test(said)) return "date";
  return null;
}

const HOLIDAYS: readonly [RegExp, number, number, string][] = [
  [/\bvespera de natal\b/, 12, 24, "véspera de Natal"], [/\bnatal\b/, 12, 25, "Natal"],
  [/\b(vespera de ano novo|reveillon|virada)\b/, 12, 31, "véspera de Ano Novo"], [/\bano novo\b/, 1, 1, "Ano Novo"],
];
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** Dia falado ("no Natal", "dia 7/9", "amanhã"), contado no fuso da loja. */
export function specialDate(text: string, now = new Date(), timeZone = "America/Sao_Paulo"): { date: string; name: string } | null {
  const said = plainSpeech(String(text ?? "").replace(/(\d)\/(\d)/g, "$1 barra $2"));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const year = Number(today.slice(0, 4));
  // Data já passada no ano vale para o próximo.
  const coming = (month: number, day: number) => {
    const made = new Date(Date.UTC(year, month - 1, day));
    if (made.getUTCMonth() !== month - 1) return null;
    return iso(made) < today ? iso(new Date(Date.UTC(year + 1, month - 1, day))) : iso(made);
  };
  const holiday = HOLIDAYS.find(([pattern]) => pattern.test(said));
  if (holiday) return { date: coming(holiday[1], holiday[2])!, name: holiday[3] };
  const typed = /\b(\d{1,2}) barra (\d{1,2})\b/.exec(said);
  if (typed) { const date = coming(Number(typed[2]), Number(typed[1])); return date ? { date, name: `dia ${typed[1].padStart(2, "0")}/${typed[2].padStart(2, "0")}` } : null; }
  if (/\bamanha\b/.test(said)) return { date: iso(new Date(Date.parse(`${today}T12:00:00Z`) + 86400000)), name: "amanhã" };
  return null;
}

/** "no Natal", "no Ano Novo", "na véspera de Natal", "no dia 07/09", "amanhã". */
export const onDate = (name: string) => name === "amanhã" ? name : /^véspera/.test(name) ? `na ${name}` : `no ${name}`;

export type BaoDateFacts = { confirmed: boolean; timezone?: string; exceptions: readonly { date: string; closed: boolean; open?: string; close?: string }[] };
/** Só o que a loja publicou para a data. Sem publicação, não presume nem o horário da semana. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export function baoDateAnswer(asked: { date: string; name: string }, facts: BaoDateFacts | null): string {
  if (!facts?.confirmed) return "Não consegui conferir os horários agora. Tente de novo daqui a pouco ou fale com a equipe.";
  const found = facts.exceptions.find((item) => item.date === asked.date);
  const day = `${asked.date.slice(8)}/${asked.date.slice(5, 7)}`;
  const name = asked.name.startsWith("dia ") ? asked.name : `${asked.name} (${day})`;
  if (!found) return `A loja ainda não publicou um horário especial para ${asked.name.startsWith("dia ") ? "o " : asked.name === "amanhã" ? "" : /^véspera/.test(asked.name) ? "a " : "o "}${name}. Confirme com a equipe mais perto da data.`;
  if (found.closed) return `${capital(onDate(name))} a loja vai estar fechada.`;
  return found.open && found.close ? `${capital(onDate(name))} a loja abre das ${found.open} às ${found.close}.` : `${capital(onDate(name))} a loja vai abrir. O horário ainda não foi publicado.`;
}

export function baoRewardAnswer(facts: { signedIn: boolean; active: boolean | null; everyOrders: number; completed: number | null }): string {
  if (facts.active === null) return "Não consegui conferir o programa de fidelidade agora.";
  if (!facts.active) return "No momento não há programa de fidelidade ativo.";
  if (!facts.signedIn) return "Entre na sua conta para eu ver quantos pedidos seus já contam.";
  const left = facts.completed === null ? null : ordersUntilReward(facts.completed, facts.everyOrders);
  if (left === null) return "Não consegui conferir seus pedidos agora. O andamento aparece na aba Fidelidade.";
  return `Você tem ${facts.completed} ${facts.completed === 1 ? "pedido concluído" : "pedidos concluídos"}. ${left === 1 ? "Falta 1 pedido" : `Faltam ${left} pedidos`} para o próximo prêmio.`;
}
