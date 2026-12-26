"use client";

import { useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminPills } from "@/components/admin/ui/AdminSection";
import { BAO_TONES, baoFrame, baoPhrase, type BaoVoiceStyle } from "@/lib/baoTone";
import styles from "./BaoGestorCard.module.css";

/** ER22: tom do Bão com prévia; nada vale para o cliente antes de salvar. */
export function BaoVoiceSettings({ saved, busy, onSave }: { saved: BaoVoiceStyle; busy: boolean; onSave: (next: BaoVoiceStyle) => Promise<boolean> }) {
  const [draft, setDraft] = useState<BaoVoiceStyle | null>(null);
  const [seed, setSeed] = useState(0);
  const style = draft ?? saved;
  const changed = style.tone !== saved.tone || style.vary !== saved.vary;
  return <>
    <AdminPills label="Tom de comunicação" options={BAO_TONES} value={style.tone} onChange={(tone) => { setDraft({ ...style, tone }); setSeed(0); }} />
    <AdminSwitch label="Variar naturalmente as respostas" detail="Muda o jeito de dizer. Valores, informações comerciais e identidade da marca não mudam." checked={style.vary} onChange={(vary) => setDraft({ ...style, vary })} />
    <div className={styles.preview}>
      <small>Prévia com perguntas de exemplo (valores ilustrativos)</small>
      <p className={styles.asked}>Como está meu pedido?</p>
      <p className={styles.answered} aria-live="polite"><span><Sparkles size={16} aria-hidden="true" />Bão</span>{baoPhrase("preparing", style, seed)}</p>
      <p className={styles.asked}>Quanto fica um lanche e um refrigerante?</p>
      <p className={styles.answered}><span><Sparkles size={16} aria-hidden="true" />Bão</span>{baoFrame("price", "Fica R$ 20,00.", style, seed)}</p>
      <button type="button" className={styles.textButton} disabled={!style.vary} onClick={() => setSeed(seed + 1)}><RefreshCw size={16} aria-hidden="true" /> Experimentar outra resposta</button>
    </div>
    <button type="button" className={styles.save} disabled={busy || !changed} onClick={() => void onSave(style).then((ok) => { if (ok) setDraft(null); })}>Salvar personalidade</button>
  </>;
}
