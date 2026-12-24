// Respostas comerciais prontas para o gestor copiar no Instagram e no WhatsApp. Nada é enviado automaticamente.
// Horários: agenda do Admin. Links: Central de canais. Cupom: cadastro do cupom. Sem texto fixo concorrente.
import { DAYS, type StoreSettings } from "@/lib/storeSchedule";
import { channelById, channelState, type OfficialChannel, channelsForStoreMode } from "@/lib/officialChannels";
import { channelPath, entryPath } from "@/lib/channelRoutes";

/** "Quinta a Domingo, das 18:00 às 23:00." Agrupa dias seguidos com o mesmo horário (semana começando na segunda). */
export function weeklyHoursSentence(settings: StoreSettings): string {
  const week = [...DAYS.slice(1), DAYS[0]];
  const groups: { from: string; to: string; hours: string; last: number }[] = [];
  week.forEach((day, index) => {
    const value = settings.schedule[day.key];
    if (!value?.enabled) return;
    const hours = `das ${value.open} às ${value.close}`, previous = groups[groups.length - 1];
    if (previous && previous.hours === hours && previous.last === index - 1) { previous.to = day.label; previous.last = index; }
    else groups.push({ from: day.label, to: day.label, hours, last: index });
  });
  return groups.map((g) => `${g.from === g.to ? g.from : `${g.from} a ${g.to}`}, ${g.hours}`).join("; ") + (groups.length ? "." : "");
}

export type ChannelReply = { id: string; title: string; where: string; text: string };

export function buildChannelReplies(input: { origin: string; channels: OfficialChannel[]; hours: string; pickupOnly: boolean; coupon: string }): ChannelReply[] {
  const { origin, channels, hours, pickupOnly, coupon } = input;
  const site = (from: "instagram" | "whatsapp") => origin + entryPath(from);
  const welcome = (link: string) => `Oi! Bem-vindo à família ❤️🍔 Você pode ver o cardápio e fazer seu pedido por aqui: ${link}\nSe precisar de ajuda, é só chamar aqui mesmo.`;
  const apps = channelsForStoreMode(channels, pickupOnly ? "platforms_pickup_only" : undefined).filter((c) => c.kind === "platform" && c.url && channelState(c) === "enabled").map((c) => `• ${c.label}: ${origin}${channelPath(c.id)}`);
  const hoursLine = hours ? `Nosso horário: ${hours}\nFeriados e mudanças aparecem no site.` : `Confira o horário de hoje no site: ${site("whatsapp")}`;
  const mode = pickupOnly ? "Pelo site o pedido é para retirar no balcão." : "Peça pelo site, com entrega ou retirada.";
  const replies: ChannelReply[] = [
    { id: "saudacao", title: "Saudação no WhatsApp", where: "WhatsApp Business · Mensagem de saudação", text: welcome(site("whatsapp")) },
    { id: "saudacao-insta", title: "Saudação no Instagram", where: "Meta Business Suite · Caixa de entrada · Automações · Mensagem de boas-vindas", text: welcome(site("instagram")) },
    { id: "ausencia", title: "Fora do horário", where: "WhatsApp Business · Mensagem de ausência", text: `Recebemos sua mensagem! ${hoursLine}\n${mode} ${site("whatsapp")}\nA gente responde por aqui assim que puder.` },
    { id: "horario", title: "Horário", where: "WhatsApp Business · Resposta rápida /horario", text: hoursLine },
  ];
  if (apps.length) replies.push({ id: "entrega", title: "Entrega pelos aplicativos", where: "WhatsApp e Instagram · Resposta rápida /entrega", text: `Para receber em casa, peça por um destes aplicativos:\n${apps.join("\n")}` });
  if (coupon) replies.push({ id: "cupom", title: "Primeira compra", where: "WhatsApp e Instagram · Resposta rápida /cupom", text: `${coupon}\n${site("instagram")}` });
  const instagram = channelById(channels, "instagram");
  if (instagram && instagram.enabled) replies.push({ id: "bio", title: "Link da bio", where: "Instagram · Editar perfil · Links", text: site("instagram") });
  return replies;
}
