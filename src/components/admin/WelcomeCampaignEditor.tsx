"use client";
import { AdminChoiceSelect } from "@/components/admin/ui/AdminChoiceSelect";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Save, Ticket } from "lucide-react";
import { db } from "@/lib/firebase";
import { ModalBase } from "@/components/ui/ModalBase";
import { WelcomeBanner } from "@/components/home/WelcomeBanner";
import { currentWelcomeCoupon, welcomeCouponSentence, WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import { AUDIENCE_LABEL, WELCOME_AUDIENCES, normalizeWelcome, type WelcomeAudience, type WelcomeCampaign } from "@/lib/welcomeCampaign";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import styles from "./OfficialChannelsAdmin.module.css";

// Edita só a divulgação. O desconto e as regras continuam sendo do cupom.
export function WelcomeCampaignEditor({ initial, saving, onClose, onSave }: { initial: WelcomeCampaign; saving: boolean; onClose: () => void; onSave: (next: WelcomeCampaign) => void }) {
  const [form, setForm] = useState(initial);
  const [conditions, setConditions] = useState<string | null>(null);
  useEffect(() => {
    void getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE)).then((snap) => {
      const rules = currentWelcomeCoupon(snap.exists() ? snap.data() : null);
      setConditions(rules ? welcomeCouponSentence(rules) : "");
    }).catch(() => setConditions(""));
  }, []);
  const set = (change: Partial<WelcomeCampaign>) => setForm((f) => ({ ...f, ...change }));
  return (
    <ModalBase title="Boas-vindas com cupom" tone="dark" onClose={onClose}>
      <div className={styles.sheet}>
        <div className={styles.share}><span><small>Cupom {WELCOME_COUPON_CODE} · regras em Cupons</small><b>{conditions === null ? "Carregando…" : conditions || "Não está valendo agora. Nada aparece para o cliente."}</b></span><Ticket size={20} aria-hidden="true" /></div>
        <AdminSwitch label="Mostrar no cardápio" checked={form.enabled} onChange={(enabled) => set({ enabled })} />
        <AdminChoiceSelect label="Para quem" value={form.audience} onChange={(audience) => set({ audience })} options={WELCOME_AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_LABEL[a] }))} />
        <label className={styles.field}><span>Título</span><input maxLength={60} value={form.title} onChange={(e) => set({ title: e.target.value })} /></label>
        <label className={styles.field}><span>Frase de apoio (opcional)</span><input maxLength={140} value={form.description} onChange={(e) => set({ description: e.target.value })} /></label>
        <div className={styles.pair}>
          <label className={styles.field}><span>Começa em</span><AdminDateField label="Começa em" value={form.startsOn} onChange={(v) => set({ startsOn: v })} /></label>
          <label className={styles.field}><span>Termina em</span><AdminDateField label="Termina em" value={form.endsOn} onChange={(v) => set({ endsOn: v })} /></label>
        </div>
        {conditions && <><small>Prévia do que o cliente vê</small><WelcomeBanner title={form.title} description={form.description} code={WELCOME_COUPON_CODE} conditions={conditions} /></>}
        <button type="button" className={styles.save} disabled={saving} onClick={() => onSave(normalizeWelcome(form))}><Save size={16} aria-hidden="true" />{saving ? "Salvando…" : "Salvar"}</button>
      </div>
    </ModalBase>
  );
}
