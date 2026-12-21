"use client";
import { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { Radio, Save } from "lucide-react";
import { db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { channelState, normalizeOfficialChannels, safeChannelUrl, STATE_LABEL, defaultChannels, type OfficialChannel } from "@/lib/officialChannels";
import { invalidateOfficialChannelsCache } from "@/hooks/useOfficialChannels";
import styles from "./OfficialChannelsAdmin.module.css";

export function OfficialChannelsAdmin() {
  const [channels, setChannels] = useState<OfficialChannel[]>(defaultChannels);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    void getDoc(doc(db, "settings", "officialChannels")).then((snap) => { if (snap.exists()) setChannels(normalizeOfficialChannels(snap.data())); })
      .catch(() => setMessage("Não consegui carregar os canais agora. Nada foi alterado."));
  }, []);
  const patch = (id: string, change: Partial<OfficialChannel>) => setChannels((list) => list.map((c) => (c.id === id ? { ...c, ...change } : c)));
  const save = async () => {
    for (const c of channels) {
      if (c.url !== null && !safeChannelUrl(c.url)) { setMessage(`O link de ${c.label} precisa começar com https://`); haptic("error"); return; }
    }
    setSaving(true); setMessage("");
    try {
      const payload = Object.fromEntries(channels.map((c) => [c.id, { enabled: c.enabled, temporarilyUnavailable: c.temporarilyUnavailable, note: c.note.trim().slice(0, 140), ...(c.url !== null ? { url: c.url } : {}) }]));
      await setDoc(doc(db, "settings", "officialChannels"), { schemaVersion: 1, channels: payload, updatedAt: serverTimestamp() }, { merge: true });
      invalidateOfficialChannelsCache(); setMessage("Canais atualizados."); haptic("success");
    } catch (error) { console.error(error); setMessage("Não foi possível salvar os canais."); haptic("error"); }
    finally { setSaving(false); }
  };
  return (
    <section className={styles.card} aria-label="Canais oficiais">
      <div className={styles.head}>
        <span>CANAIS OFICIAIS</span>
        <strong><Radio size={18} aria-hidden="true" /> Contatos, links e disponibilidade</strong>
        <p>Um só lugar para o Site, o rodapé e o Bão. Pausar um canal avisa o cliente sem apagar o link. O Site não consegue confirmar se uma plataforma está aberta de fato; ele mostra só o que você informar aqui.</p>
      </div>
      <div className={styles.list}>
        {channels.map((c) => {
          const state = channelState(c);
          return (
            <div key={c.id} className={styles.row} data-state={state}>
              <div className={styles.top}><div><b>{c.label}</b><small>{c.purpose}</small></div><span className={styles.badge} data-state={state}>{STATE_LABEL[state]}</span></div>
              <div className={styles.toggles}>
                <label><input type="checkbox" checked={c.enabled} onChange={(e) => patch(c.id, { enabled: e.target.checked })} /> Mostrar no Site</label>
                <label><input type="checkbox" checked={c.temporarilyUnavailable} disabled={!c.enabled} onChange={(e) => patch(c.id, { temporarilyUnavailable: e.target.checked })} /> Indisponível por enquanto</label>
              </div>
              {c.url !== null && <label className={styles.field}><span>Link</span><input inputMode="url" value={c.url} onChange={(e) => patch(c.id, { url: e.target.value })} /></label>}
              {c.temporarilyUnavailable && <label className={styles.field}><span>Aviso curto (opcional)</span><input maxLength={140} value={c.note} onChange={(e) => patch(c.id, { note: e.target.value })} /></label>}
            </div>
          );
        })}
      </div>
      {message && <div className={styles.feedback} role="status">{message}</div>}
      <button type="button" className={styles.save} disabled={saving} onClick={() => void save()}><Save size={16} aria-hidden="true" />{saving ? "Salvando…" : "Salvar canais"}</button>
    </section>
  );
}
