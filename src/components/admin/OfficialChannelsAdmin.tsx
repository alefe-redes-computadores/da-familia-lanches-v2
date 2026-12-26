"use client";
import { ChangeHistory } from "./ChangeHistory";
import { recordChange } from "@/lib/changeHistoryClient";
import { useEffect, useState } from "react";
import { deleteField, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Bike, Camera, ChevronRight, Copy, Globe, Megaphone, MessageCircle, Plus, Save, ShoppingBag, Sparkles, Ticket, Trash2 } from "lucide-react";
import { db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { ModalBase } from "@/components/ui/ModalBase";
import { channelState, channelTakesUrl, CUSTOM_KINDS, customChannelId, isCustomChannel, normalizeOfficialChannels, safeChannelUrl, defaultChannels, type ChannelId, type OfficialChannel, platformName, platformStoreName } from "@/lib/officialChannels";
import { sharePath } from "@/lib/channelRoutes";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import { DEFAULT_WELCOME, normalizeWelcome, type WelcomeCampaign } from "@/lib/welcomeCampaign";
import { invalidateOfficialChannelsCache } from "@/hooks/useOfficialChannels";
import { ChannelPerformanceAdmin, ChannelRepliesAdmin } from "./ChannelRepliesAdmin";
import { WelcomeCampaignEditor } from "./WelcomeCampaignEditor";
import { AdminPills } from "@/components/admin/ui/AdminSection";
import { AdminErrorState, AdminLoadingState } from "@/components/admin/ui/AdminState";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import styles from "./OfficialChannelsAdmin.module.css";

const ICONS: Partial<Record<ChannelId, typeof Globe>> = { site: Globe, whatsapp: MessageCircle, instagram: Camera, ifood: ShoppingBag, "ifood-premium": ShoppingBag, "food99-normal": Bike, "food99-premium": Bike, keeta: Bike, bao: Sparkles };

type Situation = "active" | "paused" | "hidden";
const situation = (c: OfficialChannel): Situation => !c.enabled ? "hidden" : c.temporarilyUnavailable ? "paused" : "active";
const missingLink = (c: OfficialChannel) => channelTakesUrl(c.kind) && !c.url;
const stateText = (c: OfficialChannel) => situation(c) === "hidden" ? "Oculto" : missingLink(c) ? "Sem link" : situation(c) === "paused" ? "Pausado" : "Ativo";

export function OfficialChannelsAdmin() {
  const [channels, setChannels] = useState<OfficialChannel[]>(defaultChannels);
  const [welcome, setWelcome] = useState<WelcomeCampaign>(DEFAULT_WELCOME);
  const [draft, setDraft] = useState<OfficialChannel | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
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
    if (draft.url && !safeChannelUrl(draft.url)) { flagFieldSoon('[data-field="channel-url"]'); setMessage("O link precisa começar com https://"); return; }
    const label = draft.label.trim().slice(0, 30);
    const id = adding ? customChannelId(label) : draft.id;
    const custom = isCustomChannel(id);
    if (!label) { flagFieldSoon('[data-field="channel-label"]'); setMessage("Diga o nome do canal."); return; }
    if (adding && (!isCustomChannel(id) || channels.some((c) => c.id === id || c.label.toLowerCase() === label.toLowerCase()))) { flagFieldSoon('[data-field="channel-label"]'); setMessage("Já existe um canal com esse nome."); return; }
    const entry = { enabled: draft.enabled, temporarilyUnavailable: draft.temporarilyUnavailable, note: draft.note.trim().slice(0, 140), ...(draft.url ? { url: draft.url.trim() } : {}),
      ...(channelTakesUrl(draft.kind) ? { label } : {}), ...(custom ? { kind: draft.kind, purpose: draft.purpose.trim().slice(0, 90) } : {}) };
    if (await persist({ channels: { [id]: entry } }, `${label} ${adding ? "criado" : "atualizado"}.`)) {
      const saved = { ...draft, id, label, url: draft.url ? safeChannelUrl(draft.url) : null };
      setChannels((list) => adding ? [...list, saved] : list.map((c) => c.id === id ? saved : c));
      setDraft(null);
    }
  };
  // Só o que o gestor criou pode ser apagado; os canais da loja são ocultados. Pedidos antigos não mudam.
  const removeChannel = async () => {
    if (!draft || !isCustomChannel(draft.id)) return;
    if (await persist({ channels: { [draft.id]: deleteField() } }, `${draft.label} removido.`)) { setChannels((list) => list.filter((c) => c.id !== draft.id)); setDraft(null); }
  };
  const saveWelcome = async (next: WelcomeCampaign) => {
    if (await persist({ welcome: next }, "Boas-vindas atualizadas.")) { setWelcome(next); setCampaignOpen(false); }
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setMessage("Link copiado."); } catch { setMessage("Não consegui copiar. Selecione o texto e copie."); }
  };
  const open = (c: OfficialChannel) => { setMessage(""); setAdding(false); setRemoving(false); setDraft({ ...c }); };
  const create = () => { setMessage(""); setAdding(true); setRemoving(false); setDraft({ id: "x-novo", label: "", kind: "platform", purpose: "", url: "", enabled: true, temporarilyUnavailable: false, note: "", customUrl: true }); };
  const available = channels.filter((c) => stateText(c) === "Ativo").length;
  const paused = channels.filter((c) => stateText(c) === "Pausado").length;
  // Aplicativos aparecem por plataforma; cada loja continua sendo um cadastro editável.
  const platforms = [...new Set(channels.filter((c) => c.kind === "platform").map((c) => platformName(c.label)))];
  const group = (title: string, items: OfficialChannel[], stores = false) => (
    <div className={styles.group} key={title}>
      <h3>{title}{stores && items.length > 1 && <small>{items.length} lojas</small>}</h3>
      {items.map((c) => {
        const Icon = ICONS[c.id] ?? (c.kind === "social" ? Camera : c.kind === "support" ? MessageCircle : c.kind === "communication" ? Megaphone : ShoppingBag), path = sharePath(c.id);
        return <button type="button" key={c.id} className={styles.item} data-channel={c.id} disabled={!loaded} onClick={() => open(c)}>
          <span className={styles.icon} data-channel={c.id} aria-hidden="true"><Icon size={20} /></span>
          <span className={styles.copyText}><b>{stores ? platformStoreName(c.label) : c.label}</b><small>{path ? `${path} · ` : ""}{c.purpose}</small></span>
          <span className={styles.state} data-state={stateText(c)}>{stateText(c)}</span>
          <ChevronRight size={17} aria-hidden="true" />
        </button>;
      })}
    </div>
  );
  const link = draft ? sharePath(draft.id) : null;

  // Sem leitura confirmada não há disponibilidade para mostrar: a lista padrão pareceria o cadastro real.
  if (!loaded) return <section className={styles.card} aria-label="Canais oficiais">{message ? <AdminErrorState message={message} onRetry={() => { setMessage(""); setReloadKey((value) => value + 1); }} /> : <AdminLoadingState compact label="Conferindo o cadastro" />}</section>;

  return (
    <section className={styles.card} aria-label="Canais oficiais">
      <header className={styles.summary}>
        <h3>Canais oficiais</h3>
        <p>{available} disponíveis{paused ? ` · ${paused} ${paused === 1 ? "pausado" : "pausados"}` : ""}. Quem informa a disponibilidade é você: o Site não consulta os aplicativos.</p>
      </header>
      {group("Canais próprios", channels.filter((c) => c.kind !== "platform"))}
      {platforms.map((name) => group(name, channels.filter((c) => c.kind === "platform" && platformName(c.label) === name), true))}
      <button type="button" className={styles.add} disabled={!loaded} onClick={create}><Plus size={16} aria-hidden="true" />Adicionar canal</button>
      <button type="button" className={styles.item} disabled={!loaded} onClick={() => setCampaignOpen(true)}>
        <span className={styles.icon} data-channel="welcome" aria-hidden="true"><Ticket size={20} /></span>
        <span className={styles.copyText}><b>Boas-vindas com cupom</b><small>{welcome.enabled ? welcome.title : "Divulgação desligada"}</small></span>
        <span className={styles.state} data-state={welcome.enabled ? "Ativo" : "Oculto"}>{welcome.enabled ? "Ligada" : "Desligada"}</span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
      {message && !draft && <div className={styles.feedback} role="status">{message}</div>}
      <ChannelPerformanceAdmin channels={channels} />
      <ChannelRepliesAdmin channels={channels} />

      {draft && <ModalBase title={adding ? "Novo canal" : draft.label} tone="dark" onClose={() => setDraft(null)}>
        <div className={styles.sheet}>
          {!adding && <p>{draft.purpose}</p>}
          {channelTakesUrl(draft.kind) && <label className={styles.field}><span>Nome</span><input data-field="channel-label" maxLength={30} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></label>}
          {(adding || isCustomChannel(draft.id)) && <AdminPills label="Tipo" options={CUSTOM_KINDS.map(({ kind, title }) => [kind, title] as const)} value={draft.kind as (typeof CUSTOM_KINDS)[number]["kind"]} onChange={(kind) => setDraft({ ...draft, kind })} />}
          {(adding || isCustomChannel(draft.id)) && <label className={styles.field}><span>Para que serve (opcional)</span><input maxLength={90} placeholder={CUSTOM_KINDS.find((item) => item.kind === draft.kind)?.purpose} value={draft.purpose} onChange={(e) => setDraft({ ...draft, purpose: e.target.value })} /></label>}
          {link && !adding && <div className={styles.share}><span><small>Link para divulgar</small><b>{SITE_ORIGIN.replace("https://", "")}{link}</b></span><button type="button" className={styles.copy} aria-label="Copiar link" onClick={() => void copy(SITE_ORIGIN + link)}><Copy size={16} aria-hidden="true" />Copiar</button></div>}
          {channelTakesUrl(draft.kind) && <label className={styles.field}><span>Endereço de destino</span><input data-field="channel-url" inputMode="url" placeholder="Cole o endereço com https://" value={draft.url ?? ""} onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></label>}
          {missingLink(draft) && <p>Sem endereço, o canal não aparece para o cliente.</p>}
          <AdminPills label="Disponibilidade" options={[["active", "Visível"], ["paused", "Pausado"], ["hidden", "Oculto"]] as const} value={situation(draft)} onChange={(value) => setDraft({ ...draft, enabled: value !== "hidden", temporarilyUnavailable: value === "paused" })} />
          {situation(draft) === "paused" && <label className={styles.field}><span>Aviso para o cliente (opcional)</span><input maxLength={140} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></label>}
          {message && <div className={styles.feedback} role="status">{message}</div>}
          <button type="button" className={styles.save} disabled={saving} onClick={() => void saveChannel()}><Save size={16} aria-hidden="true" />{saving ? "Salvando…" : "Salvar alterações"}</button>
          {!adding && isCustomChannel(draft.id) && <button type="button" className={styles.add} disabled={saving} onClick={() => removing ? void removeChannel() : setRemoving(true)}><Trash2 size={16} aria-hidden="true" />{removing ? "Tocar de novo para remover" : "Remover canal"}</button>}
        </div>
      </ModalBase>}
      {campaignOpen && <WelcomeCampaignEditor initial={welcome} saving={saving} onClose={() => setCampaignOpen(false)} onSave={(next) => void saveWelcome(next)} />}
      <ChangeHistory target="channels" onReverted={() => { invalidateOfficialChannelsCache(); setMessage("Mudança desfeita."); setReloadKey((key) => key + 1); }} />
    </section>
  );
}
