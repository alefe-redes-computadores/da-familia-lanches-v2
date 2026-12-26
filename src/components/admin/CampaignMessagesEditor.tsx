"use client";

import { AdminSwitch } from "./ui/AdminSwitch";
import { CampaignDecor } from "@/components/ui/CampaignDecor";
import { BrandMark } from "@/components/ui/BrandMark";
import { fillCampaignText } from "@/lib/campaignMessages";
import { CAMPAIGN_MOMENTS, CAMPAIGN_TEMPLATES, DECORATIONS, type CampaignDecoration, type CampaignMessages, type CampaignMoment, type VisualCampaign } from "@/lib/visualCampaigns";
import styles from "./CampaignMessagesEditor.module.css";

/** Dados de exemplo só para a prévia; nenhum cliente real aparece aqui. */
const SAMPLE = { nome: "Maria", pedido: "1A2B3C4D" };

export function CampaignDecorationPicker({ value, onChange }: { value: CampaignDecoration | undefined; onChange: (next: CampaignDecoration) => void }) {
  return <div className={styles.decorations} role="group" aria-label="Enfeite da marca">{DECORATIONS.map(({ key, label }) => <button type="button" key={key} aria-pressed={(value ?? "none") === key} onClick={() => onChange(key)}>
    <span className={styles.mark} aria-hidden="true"><BrandMark /><CampaignDecor kind={key} className={styles.decor} /></span>{label}
  </button>)}</div>;
}

export function CampaignMessagesEditor({ campaign, onChange }: { campaign: VisualCampaign; onChange: (next: CampaignMessages) => void }) {
  const messages = campaign.messages ?? {};
  const set = (key: CampaignMoment, value: { on: boolean; text: string }) => onChange({ ...messages, [key]: value });
  const template = (name: "christmas" | "newyear") => {
    // O modelo preenche só o que está vazio: texto já escrito não é trocado.
    const next: CampaignMessages = { ...messages };
    for (const { key } of CAMPAIGN_MOMENTS) if (!next[key]?.text && CAMPAIGN_TEMPLATES[name][key]) next[key] = { ...CAMPAIGN_TEMPLATES[name][key]! };
    onChange(next);
  };
  const group = (channel: "site" | "bot", title: string, detail: string) => <section className={styles.group}>
    <h5>{title}</h5><p>{detail}</p>
    {CAMPAIGN_MOMENTS.filter((moment) => moment.channel === channel).map(({ key, label }) => {
      const item = messages[key] ?? { on: false, text: "" };
      const preview = fillCampaignText(item.text, SAMPLE);
      return <div className={styles.moment} key={key}>
        <AdminSwitch label={label} detail={key === "confirmed" ? "Sem aviso próprio hoje" : item.on ? "Ligada" : "Desligada"} checked={item.on} onChange={(on) => set(key, { ...item, on })} />
        {item.on && <>
          <textarea aria-label={`Mensagem: ${label}`} rows={3} maxLength={280} value={item.text} onChange={(event) => set(key, { ...item, text: event.target.value })} />
          {preview ? <p className={channel === "bot" ? styles.bubble : styles.line} aria-label={`Prévia: ${label}`}>{preview}</p> : <p className={styles.empty}>Sem texto, nada é mostrado.</p>}
        </>}
      </div>;
    })}
  </section>;
  return <div className={styles.root}>
    <div className={styles.templates}><button type="button" onClick={() => template("christmas")}>Usar modelo de Natal</button><button type="button" onClick={() => template("newyear")}>Usar modelo de Ano Novo</button></div>
    <p className={styles.hint}>Use {"{nome}"} e {"{pedido}"}. A mensagem acompanha avisos que já seriam enviados; a campanha não dispara mensagem sozinha.</p>
    {group("site", "No Site", "Aparece só enquanto a campanha estiver no ar.")}
    {group("bot", "No WhatsApp", "O texto fica gravado junto do aviso, mas o robô atual ainda não o escreve na mensagem. Até a atualização dele, o cliente não recebe este texto no WhatsApp.")}
  </div>;
}
