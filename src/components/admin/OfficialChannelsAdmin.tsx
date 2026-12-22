"use client";
import { ChangeHistory } from "./ChangeHistory";
import { recordChange } from "@/lib/changeHistoryClient";
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Bike, Camera, ChevronRight, Copy, Globe, MessageCircle, Save, ShoppingBag, Sparkles, Ticket } from "lucide-react";
import { db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { ModalBase } from "@/components/ui/ModalBase";
import { channelState, channelTakesUrl, normalizeOfficialChannels, safeChannelUrl, defaultChannels, type ChannelId, type OfficialChannel } from "@/lib/officialChannels";
import { sharePath } from "@/lib/channelRoutes";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import { DEFAULT_WELCOME, normalizeWelcome, type WelcomeCampaign } from "@/lib/welcomeCampaign";
import { invalidateOfficialChannelsCache } from "@/hooks/useOfficialChannels";
import { ChannelPerformanceAdmin, ChannelRepliesAdmin } from "./ChannelRepliesAdmin";
import { WelcomeCampaignEditor } from "./WelcomeCampaignEditor";
import styles from "./OfficialChannelsAdmin.module.css";

const ICONS: Record<ChannelId, typeof Globe> = { site: Globe, whatsapp: MessageCircle, instagram: Camera, ifood: ShoppingBag, "ifood-premium": ShoppingBag, "food99-normal": Bike, "food99-premium": Bike, keeta: Bike, bao: Sparkles };

type Situation = "active" | "paused" | "hidden";
const situation = (c: OfficialChannel): Situation => !c.enabled ? "hidden" : c.temporarilyUnavailable ? "paused" : "active";
const missingLink = (c: OfficialChannel) => channelTakesUrl(c.kind) && !c.url;
const stateText = (c: OfficialChannel) => situation(c) === "hidden" ? "Oculto" : missingLink(c) ? "Sem link" : situation(c) === "paused" ? "Pausado" : "Ativo";

export function OfficialChannelsAdmin() {
  const [channels, setChannels] = useState<OfficialChannel[]>(defaultChannels);
  const [welcome, setWelcome] = useState<WelcomeCampaign>(DEFAULT_WELCOME);
  const [draft, setDraft] = useState<OfficialChannel | null>(null);
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    void getDoc(doc(db, "settings", "officialChannels")).then((snap) => {
      if (snap.exists()) { setChannels(normalizeOfficialChannels(snap.data())); setWelcome(normalizeWelcome(snap.data().welcome)); }
      setLoaded(true);
    }).catch(() => setMessage("Não consegui carregar os canais agora. Nada foi alterado."));
  }, [reloadKey]);

  const persist = async (data: Record<string, unknown>, done: string) => {
    setSaving(true); setMessage("");
    try {
      const previous = await getDoc(doc(db, "settings", "officialChannels")).then((snap) => snap.data() ?? null).catch(() => null);
      await setDoc(doc(db, "settings", "officialChannels"), { schemaVersion: 1, ...data, updatedAt: serverTimestamp() }, { merge: true });
      recordChange("channels", previous);
      invalidateOfficialChannelsCache(); setMessage(done); haptic("success"); return true;
    } catch (error) { console.error(error); setMessage("Não foi possível salvar."); haptic("error"); return false; }
    finally { setSaving(false); }
  };
  // Grava só o canal editado: os outros continuam como estão no banco.
  const saveChannel = async () => {
    if (!draft) return;
    if (draft.url && !safeChannelUrl(draft.url)) { setMessage("O link precisa começar com https://"); haptic("error"); return; }
    const entry = { enabled: draft.enabled, temporarilyUnavailable: draft.temporarilyUnavailable, note: draft.note.trim().slice(0, 140), ...(draft.url ? { url: draft.url.trim() } : {}) };
    if (await persist({ channels: { [draft.id]: entry } }, `${draft.label} atualizado.`)) {
      setChannels((list) => list.map((c) => c.id === draft.id ? { ...draft, url: draft.url ? safeChannelUrl(draft.url) : null } : c));
      setDraft(null);
    }
  };
  const saveWelcome = async (next: WelcomeCampaign) => {
    if (await persist({ welcome: next }, "Boas-vindas atualizadas.")) { setWelcome(next); setCampaignOpen(false); }
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setMessage("Link copiado."); } catch { setMessage("Não consegui copiar. Selecione o texto e copie."); }
  };
  const open = (c: OfficialChannel) => { setMessage(""); setDraft({ ...c }); };
  const available = channels.filter((c) => stateText(c) === "Ativo").length;
  const paused = channels.filter((c) => stateText(c) === "Pausado").length;
  const group = (title: string, items: OfficialChannel[]) => (
    <div className={styles.group}>
      <h3>{title}</h3>
      {items.map((c) => {
        const Icon = ICONS[c.id], path = sharePath(c.id);
        return <button type="button" key={c.id} className={styles.item} data-channel={c.id} disabled={!loaded} onClick={() => open(c)}>
          <span className={styles.icon} data-channel={c.id} aria-hidden="true"><Icon size={20} /></span>
          <span className={styles.copyText}><b>{c.label}</b><small>{path ? `${path} · ` : ""}{c.purpose}</small></span>
          <span className={styles.state} data-state={stateText(c)}>{stateText(c)}</span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>;
      })}
    </div>
  );
  const link = draft ? sharePath(draft.id) : null;

  return (
    <section className={styles.card} aria-label="Canais oficiais">
      <header className={styles.summary}>
        <h3>Canais oficiais</h3>
        <p>{available} disponíveis{paused ? ` · ${paused} ${paused === 1 ? "pausado" : "pausados"}` : ""}. Quem informa a disponibilidade é você: o Site não consulta os aplicativos.</p>
      </header>
      {group("Canais próprios", channels.filter((c) => c.kind !== "platform"))}
      {group("Aplicativos de entrega", channels.filter((c) => c.kind === "platform"))}
      <button type="button" className={styles.item} disabled={!loaded} onClick={() => setCampaignOpen(true)}>
        <span className={styles.icon} data-channel="welcome" aria-hidden="true"><Ticket size={20} /></span>
        <span className={styles.copyText}><b>Boas-vindas com cupom</b><small>{welcome.enabled ? welcome.title : "Divulgação desligada"}</small></span>
        <span className={styles.state} data-state={welcome.enabled ? "Ativo" : "Oculto"}>{welcome.enabled ? "Ligada" : "Desligada"}</span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
      {message && !draft && <div className={styles.feedback} role="status">{message}</div>}
      <ChannelPerformanceAdmin channels={channels} />
      <ChannelRepliesAdmin channels={channels} />

      {draft && <ModalBase title={draft.label} tone="dark" onClose={() => setDraft(null)}>
        <div className={styles.sheet}>
          <p>{draft.purpose}</p>
          {link && <div className={styles.share}><span><small>Link para divulgar</small><b>{SITE_ORIGIN.replace("https://", "")}{link}</b></span><button type="button" className={styles.copy} aria-label="Copiar link" onClick={() => void copy(SITE_ORIGIN + link)}><Copy size={16} aria-hidden="true" />Copiar</button></div>}
          {channelTakesUrl(draft.kind) && <label className={styles.field}><span>Endereço de destino</span><input inputMode="url" placeholder="Cole o endereço com https://" value={draft.url ?? ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></label>}
          {missingLink(draft) && <p>Sem endereço, o canal não aparece para o cliente.</p>}
          <fieldset className={styles.choices}><legend>Disponibilidade</legend>
            {([["active", "Ativo, visível para o cliente"], ["paused", "Pausado por enquanto"], ["hidden", "Oculto no Site"]] as const).map(([value, title]) => <label key={value} className={styles.check}>
              <input type="radio" name="situation" checked={situation(draft) === value} onChange={() => setDraft({ ...draft, enabled: value !== "hidden", temporarilyUnavailable: value === "paused" })} />{title}
            </label>)}
          </fieldset>
          {situation(draft) === "paused" && <label className={styles.field}><span>Aviso para o cliente (opcional)</span><input maxLength={140} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>}
          {message && <div className={styles.feedback} role="status">{message}</div>}
          <button type="button" className={styles.save} disabled={saving} onClick={() => void saveChannel()}><Save size={16} aria-hidden="true" />{saving ? "Salvando…" : "Salvar alterações"}</button>
        </div>
      </ModalBase>}
      {campaignOpen && <WelcomeCampaignEditor initial={welcome} saving={saving} onClose={() => setCampaignOpen(false)} onSave={(next) => void saveWelcome(next)} />}
      <ChangeHistory target="channels" onReverted={() => { invalidateOfficialChannelsCache(); setMessage("Mudança desfeita."); setReloadKey((key) => key + 1); }} />
    </section>
  );
}
