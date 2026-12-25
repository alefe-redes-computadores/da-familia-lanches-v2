/** Texto das mensagens de campanha. Módulo puro: texto simples, sem HTML, sem disparo próprio.
 * A mensagem sazonal só acompanha um aviso que já sairia; nunca substitui valor, situação ou instrução. */
import type { CampaignMessages, CampaignMoment } from "@/lib/visualCampaigns";

const plain = (value: unknown) => String(value ?? "").replace(/[<>]/g, "").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, 280);

/** Só {nome} e {pedido}. Sem o dado, a lacuna some junto com a vírgula que sobraria. */
export function fillCampaignText(template: string, values: { nome?: string | null; pedido?: string | null }): string {
  const nome = plain(values.nome).split(" ")[0] ?? "", pedido = plain(values.pedido);
  return plain(template)
    .replace(/\{nome\}/gi, nome).replace(/\{pedido\}/gi, pedido ? `#${pedido.replace(/^#/, "")}` : "")
    .replace(/\{[^{}]*\}/g, "")
    .replace(/,\s*(?=[!?.,])/g, "").replace(/\s+([!?.,;:])/g, "$1").replace(/^[\s,;:]+/, "").replace(/[ \t]{2,}/g, " ").trim()
    .replace(/^\p{Ll}/u, (letter) => letter.toLocaleUpperCase("pt-BR"));
}

export function campaignMessage(campaign: { messages?: CampaignMessages } | null | undefined, moment: CampaignMoment, values: { nome?: string | null; pedido?: string | null } = {}): string {
  const item = campaign?.messages?.[moment];
  return item?.on && item.text ? fillCampaignText(item.text, values) : "";
}
