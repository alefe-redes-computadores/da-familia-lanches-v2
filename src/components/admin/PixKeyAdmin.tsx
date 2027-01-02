"use client";
import { useCallback, useEffect, useState } from "react";
import { GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { Save } from "lucide-react";
import { auth } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { PIX_KEY_TYPES, type PixKeyType } from "@/lib/pixKey";
import { AdminPills, AdminSection } from "@/components/admin/ui/AdminSection";
import { useAdminConfirm } from "@/components/admin/ui/AdminExperienceProvider";
import styles from "./StoreProfileAdmin.module.css";

type Pix = { key: string; registered: boolean; history: { id: string; at: number; by: string; from: string; to: string }[] };
const TYPES = Object.entries(PIX_KEY_TYPES) as [PixKeyType, string][];
const ERRORS: Record<string, string> = {
  PIX_KEY_INVALID: "Confira o tipo e a chave: as duas digitações precisam ser iguais e válidas.",
  CHANGED_SINCE: "A chave mudou em outro lugar. Recarreguei para você conferir.",
  SAME_KEY: "Essa já é a chave atual.",
  UNAUTHORIZED: "Só um administrador permanente pode ver ou trocar a chave Pix.",
};

/** Destino do dinheiro: troca digitada duas vezes, confirmada, com login recente e registro de quem fez. */
export function PixKeyAdmin() {
  const confirm = useAdminConfirm();
  const [pix, setPix] = useState<Pix | null>(null);
  const [type, setType] = useState<PixKeyType>("telefone");
  const [key, setKey] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const call = async (body?: object) => {
    const token = await auth.currentUser?.getIdToken();
    const response = await fetch("/api/admin/pix-key", { method: body ? "POST" : "GET", cache: "no-store", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { ok: response.ok, data: await response.json().catch(() => ({})) };
  };
  const load = useCallback(() => {
    void call().then(({ ok, data }) => { if (ok) setPix(data as Pix); else setMessage(ERRORS[data.error] ?? "Não consegui carregar a chave Pix agora."); })
      .catch(() => setMessage("Não consegui carregar a chave Pix agora."));
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    if (!pix || busy) return;
    const approved = await confirm({ title: "Trocar a chave Pix?", message: `Os próximos pedidos serão pagos em ${key.trim()}. Hoje: ${pix.key}. Pedidos já feitos não mudam.`, tone: "danger", confirmLabel: "Trocar a chave" });
    if (!approved) return;
    setBusy(true); setMessage("");
    try {
      const body = { type, key, repeat, expected: pix.key };
      let result = await call(body);
      if (result.data.error === "RECENT_LOGIN_REQUIRED" && auth.currentUser) {
        await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider());
        await auth.currentUser.getIdToken(true);
        result = await call(body);
      }
      if (result.ok) { setKey(""); setRepeat(""); setMessage("Chave Pix trocada. Vale para os próximos pedidos."); haptic("success"); load(); return; }
      setMessage(ERRORS[result.data.error] ?? "A chave não foi trocada."); haptic("error");
      if (result.data.error === "CHANGED_SINCE") load();
    } catch { setMessage("A chave não foi trocada. Confirme o seu login e tente de novo."); haptic("error"); }
    finally { setBusy(false); }
  };

  return <div className={styles.screen}>
    <AdminSection title="Chave Pix" hint="É para onde vai o dinheiro dos próximos pedidos. Confira com o banco antes de trocar.">
      <div className={styles.fact}><div className={styles.factHead}><strong>{pix ? pix.key : "Carregando…"}</strong></div></div>
      <AdminPills label="Tipo da nova chave" options={TYPES} value={type} onChange={setType} />
      <div className={styles.fields}>
        <label className={styles.wide}>Nova chave<input value={key} maxLength={120} autoComplete="off" disabled={!pix} onChange={(event) => setKey(event.target.value)} /></label>
        <label className={styles.wide}>Digite a nova chave outra vez<input value={repeat} maxLength={120} autoComplete="off" disabled={!pix} onPaste={(event) => event.preventDefault()} onChange={(event) => setRepeat(event.target.value)} /></label>
      </div>
      {message && <p role="status" className={styles.message}>{message}</p>}
      <button type="button" className={styles.save} disabled={!pix || busy || !key.trim() || key.trim() !== repeat.trim()} onClick={() => void save()}><Save size={18} aria-hidden="true" />{busy ? "Trocando…" : "Trocar chave Pix"}</button>
      {pix?.history.map((item) => <div key={item.id} className={styles.fact}><small>{new Date(item.at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {item.by}<br />{item.from} → {item.to}</small></div>)}
    </AdminSection>
  </div>;
}
