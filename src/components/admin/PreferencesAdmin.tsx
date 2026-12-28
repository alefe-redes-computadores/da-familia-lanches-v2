"use client";

import { useEffect, useState } from "react";
import { Bell, Check, ChevronRight, RefreshCw } from "lucide-react";
import { collection, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { IS_HML } from "@/lib/buildInfo";
import { HML_ADMINS_COLLECTION, hmlAdminActive } from "@/lib/hmlAdmin";
import { haptic } from "@/lib/haptics";
import { ADMIN_EMAILS } from "@/lib/adminAuthorization";
import styles from "./PreferencesAdmin.module.css";

type Density = "compact" | "comfortable";

const OPTIONS: Array<{ value: Density; title: string; text: string; bars: number }> = [
  { value: "comfortable", title: "Confortável", text: "Listas mais espaçadas, fáceis de tocar.", bars: 3 },
  { value: "compact", title: "Compacto", text: "Mais pedidos e itens por tela.", bars: 5 },
];

export function PreferencesAdmin({ density, onDensity, onOpenNotifications }: { density: Density; onDensity: (value: Density) => void; onOpenNotifications?: () => void }) {
  const [permission, setPermission] = useState("unknown");
  const [updating, setUpdating] = useState(false);
  // Homologação: quem tem acesso de verdade inclui as contas de teste. `null` = esta conta não pode listá-las.
  const [testers, setTesters] = useState<string[] | null>(null);
  const me = (IS_HML && auth.currentUser?.email?.toLowerCase()) || "";
  useEffect(() => {
    if (!IS_HML) return;
    return onSnapshot(collection(db, HML_ADMINS_COLLECTION), (snap) => setTesters(snap.docs.filter((d) => hmlAdminActive(d.data())).map((d) => d.id)), () => setTesters(null));
  }, []);
  useEffect(() => { setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission); }, []);
  const permissionLabel = permission === "granted" ? "Ativadas neste aparelho" : permission === "denied" ? "Bloqueadas neste aparelho" : permission === "default" ? "Ainda não ativadas" : "Não disponíveis neste aparelho";

  // Remove só os arquivos guardados do app (cache). Não apaga pedidos, login nem preferências.
  const refreshApp = async () => {
    if (updating) return;
    setUpdating(true); haptic("step");
    try {
      if ("caches" in window) { const keys = await caches.keys(); await Promise.all(keys.filter((key) => key.startsWith("dfl-admin-")).map((key) => caches.delete(key))); }
      const registration = await navigator.serviceWorker?.getRegistration?.();
      await registration?.update();
    } catch { /* segue para recarregar mesmo assim */ }
    window.location.reload();
  };

  return (
    <div className={styles.root}>
      <section className={styles.block} aria-labelledby="pref-density">
        <div className={styles.blockHead}><h2 id="pref-density">Densidade das listas</h2><p>Escolha quanto cabe em cada tela do painel.</p></div>
        <div className={styles.options} role="radiogroup" aria-label="Densidade do painel">
          {OPTIONS.map((option) => (
            <button key={option.value} type="button" role="radio" aria-checked={density === option.value} data-active={density === option.value} data-density={option.value} onClick={() => { haptic("step"); onDensity(option.value); }}>
              <span className={styles.preview} aria-hidden="true">{Array.from({ length: option.bars }).map((_, i) => <i key={i} />)}</span>
              <strong>{option.title}{density === option.value && <Check size={16} aria-hidden="true" />}</strong>
              <small>{option.text}</small>
            </button>
          ))}
        </div>
        <p className={styles.note}>Fica salvo só neste aparelho.</p>
      </section>

      <section className={styles.block} aria-labelledby="pref-device">
        <div className={styles.blockHead}><h2 id="pref-device">Avisos neste aparelho</h2></div>
        <ul className={styles.rows}>
          <li>
            <button type="button" onClick={() => { haptic("step"); onOpenNotifications?.(); }} disabled={!onOpenNotifications}>
              <span className={styles.rowIcon}><Bell size={20} aria-hidden="true" /></span>
              <span className={styles.rowText}><strong>Notificações</strong><small data-level={permission}>{permissionLabel}</small></span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
          <li>
            <button type="button" onClick={() => void refreshApp()} disabled={updating}>
              <span className={styles.rowIcon}><RefreshCw size={20} aria-hidden="true" className={updating ? styles.spin : undefined} /></span>
              <span className={styles.rowText}><strong>Atualizar o painel</strong><small>{updating ? "Baixando a versão mais nova…" : "Baixa a versão mais nova. Não apaga pedidos nem login."}</small></span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>

      <section className={styles.block} aria-labelledby="pref-team">
        {IS_HML ? <>
          <div className={styles.blockHead}><h2 id="pref-team">Equipe e acesso</h2><p>Na homologação o acesso é diferente da loja real: o proprietário faz tudo; as contas de teste liberadas consultam, cancelam e avançam pedidos (aceite, preparo, despacho e conclusão).</p></div>
          <ul className={styles.team}>
            <li>{ADMIN_EMAILS[0]} · proprietário</li>
            {testers?.map((email) => <li key={email}>{email} · conta de teste liberada{email === me ? " (você)" : ""}</li>)}
            {me && me !== ADMIN_EMAILS[0] && !testers?.includes(me) && <li>{me} · você, conta de teste liberada</li>}
          </ul>
          <p className={styles.teamNote}>{testers === null ? "A lista de contas de teste só aparece para o proprietário." : testers.length ? "Liberar ou retirar é feito no Centro de Homologação." : "Nenhuma conta de teste liberada."}</p>
        </> : <>
          <div className={styles.blockHead}><h2 id="pref-team">Equipe e acesso</h2><p>Só estas contas entram no painel. Por segurança, incluir ou retirar alguém é feito pelo suporte técnico.</p></div>
          <ul className={styles.team}>{ADMIN_EMAILS.map((email) => <li key={email}>{email}</li>)}</ul>
        </>}
      </section>
    </div>
  );
}
