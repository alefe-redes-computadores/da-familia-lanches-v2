/** Bão — pedido de agendamento e perguntas curtas sobre dia ("e sábado?"). Módulo puro: entende e orienta; não marca
 * nada, não grava e não promete horário — quem valida os horários é o fechamento do pedido. */
import { plainSpeech } from "@/lib/baoPeople";

const DAYS: Record<string, string> = { hoje: "hoje", amanha: "amanhã", domingo: "domingo", segunda: "segunda", terca: "terça", quarta: "quarta", quinta: "quinta", sexta: "sexta", sabado: "sábado" };
const DAY = "(hoje|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado)(?: feira)?";

export const readBaoDay = (text: string): string | null => DAYS[new RegExp(`\\b${DAY}\\b`).exec(plainSpeech(text))?.[1] ?? ""] ?? null;
/** A frase é só um dia: "e sábado?", "no domingo". */
export const readBaoBareDay = (text: string): string | null => DAYS[new RegExp(`^(?:e |mas |entao )?(?:no |na |pra |para )?${DAY}$`).exec(plainSpeech(text))?.[1] ?? ""] ?? null;

function readTime(text: string): string | null {
  const said = String(text ?? "").toLowerCase();
  const match = /\b(\d{1,2})\s*(?:h(?:oras?)?|:)\s*(\d{2})?(?![a-zà-ú0-9])/.exec(said) ?? /(?:^|\s)(?:às|as)\s+(\d{1,2})(?![\d,.])(?!\s*(?:reais|pessoas|lanches))/.exec(said);
  const hour = Number(match?.[1]);
  return match && hour <= 23 && Number(match[2] ?? 0) <= 59 ? `${hour}h${match[2] && match[2] !== "00" ? match[2] : ""}` : null;
}

export type BaoSchedule = { day: string | null; time: string | null };
/** `previous`: o agendamento de que a conversa já falava; "melhor às 21h" e "e sábado?" só mudam o que foi dito. */
export function readBaoSchedule(text: string, previous: BaoSchedule | null): BaoSchedule | null {
  const said = plainSpeech(text), day = readBaoDay(text), time = readTime(text);
  if (/\b(agendar|agendamento|agendado|agenda pra|deixar marcado|marcar (?:o )?(?:pedido|para|pra))\b/.test(said) && !/\b(cancel\w*|reagend\w*|meu agendamento|meu pedido)\b/.test(said))
    return { day: day ?? previous?.day ?? null, time: time ?? previous?.time ?? null };
  if (!previous || said.split(" ").length > 7 || /\b(abre\w*|fecha\w*|funciona\w*)\b/.test(said)) return null;
  if (readBaoBareDay(text) || (time && /^(?:melhor |na verdade |entao |pode ser |muda |troca |prefiro |e |mas )*(?:para |pra )?(?:as |a )?\d/.test(said))) return { day: day ?? previous.day, time: time ?? previous.time };
  return null;
}

export function baoScheduleReply({ day, time }: BaoSchedule): string {
  const when = [day, time ? `às ${time}` : null].filter(Boolean).join(" ");
  return when
    ? `Anotado aqui na conversa: ${when}. Para marcar de verdade, monte o pedido e, ao finalizar, toque em agendar: só aparecem os horários que a loja aceita.`
    : "Dá para agendar na hora de finalizar o pedido: lá aparecem os dias e horários que a loja aceita. Para quando você quer?";
}
