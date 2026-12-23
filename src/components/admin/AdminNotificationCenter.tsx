"use client";

import { DflNotice } from "@/components/ui/DflNotice";
import { noticeTone } from "@/lib/noticeTone";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, CalendarClock, ChevronRight, CircleAlert, Clock3, ShoppingBag, PackageCheck, Volume2, Moon, EyeOff, RefreshCw, Send, ShieldCheck, Smartphone, Radio, X } from "lucide-react";
import { haptic } from "@/lib/haptics";
import {
  DEFAULT_ADMIN_NOTIFICATION_PREFS,
  readAdminNotificationPrefs,
  writeAdminNotificationPrefs,
  type AdminNotificationPrefs,
} from "@/lib/adminNotificationPrefs";
import Link from "next/link";
import type { AdminOrder } from "@/lib/adminOrders";
import type { OrderTab } from "@/lib/adminGlobalSearch";
import { MAX_NOTICES, NOTICE_KIND_LABEL, buildAdminNotices, filterNotices, type NoticeFilter } from "@/lib/adminNoticeList";
import styles from "./AdminNotificationCenter.module.css";

type PermissionState = NotificationPermission | "unsupported";

export function AdminNotificationCenter({
  open,
  onClose,
  attentionCount,
  orders = [],
  onOpenOrder,
}: {
  open: boolean;
  onClose: () => void;
  attentionCount: number;
  orders?: ReadonlyArray<AdminOrder>;
  onOpenOrder?: (id: string, tab: OrderTab) => void;
}) {
  const [noticeFilter, setNoticeFilter] = useState<NoticeFilter>("todos");
  const [noticeNow, setNoticeNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const tick = window.setInterval(() => setNoticeNow(Date.now()), 30000);
    const first = window.requestAnimationFrame(() => setNoticeNow(Date.now()));
    return () => { window.clearInterval(tick); window.cancelAnimationFrame(first); };
  }, [open]);
  const allNotices = useMemo(() => buildAdminNotices(orders, noticeNow), [orders, noticeNow]);
  const notices = useMemo(() => filterNotices(allNotices, noticeFilter).slice(0, MAX_NOTICES), [allNotices, noticeFilter]);
  const noticeCounts = useMemo(() => ({ todos: allNotices.length, atencao: filterNotices(allNotices, "atencao").length, novos: filterNotices(allNotices, "novos").length }), [allNotices]);
  const [prefs, setPrefs] = useState<AdminNotificationPrefs>(DEFAULT_ADMIN_NOTIFICATION_PREFS);
  const [permission, setPermission] = useState<PermissionState>("unsupported");
  const [serviceWorkerReady, setServiceWorkerReady] = useState(false);
  const [lastSync, setLastSync] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const syncTimeoutRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
  }, []);

  const refreshStatus = useCallback(() => {
    setPrefs(readAdminNotificationPrefs());
    setPermission("Notification" in window ? Notification.permission : "unsupported");
    setLastSync(Number(localStorage.getItem("dfl-admin-push-sync-v82") || 0));
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.ready.then((r) => setServiceWorkerReady(Boolean(r.active))).catch(() => setServiceWorkerReady(false));
    } else {
      setServiceWorkerReady(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    // O primeiro refresh consulta sistemas externos depois do commit da abertura.
    // Os eventos continuam atualizando imediatamente e possuem limpeza simetrica.
    const initialRefreshFrame = window.requestAnimationFrame(refreshStatus);
    const onRefresh = () => refreshStatus();
    const onSyncSuccess = () => {
      if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
      refreshStatus();
      setBusy(null);
      setMessage("Token sincronizado com sucesso neste aparelho.");
    };
    const onSyncFailed = () => {
      if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
      refreshStatus();
      setBusy(null);
      setMessage("Não foi possível sincronizar o push. Confira a conexão e tente novamente.");
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshStatus();
    };
    window.addEventListener("dfl:admin-notification-prefs-changed", onRefresh);
    window.addEventListener("dfl:admin-push-sync-complete", onRefresh);
    window.addEventListener("dfl:admin-push-sync-complete", onSyncSuccess);
    window.addEventListener("dfl:admin-push-sync-failed", onSyncFailed);
    window.addEventListener("focus", onRefresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.cancelAnimationFrame(initialRefreshFrame);
      window.removeEventListener("dfl:admin-notification-prefs-changed", onRefresh);
      window.removeEventListener("dfl:admin-push-sync-complete", onRefresh);
      window.removeEventListener("dfl:admin-push-sync-complete", onSyncSuccess);
      window.removeEventListener("dfl:admin-push-sync-failed", onSyncFailed);
      window.removeEventListener("focus", onRefresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [open, refreshStatus]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const environment = useMemo(() => {
    if (typeof document === "undefined") return "Web";
    return document.referrer.startsWith("android-app://") ||
      window.matchMedia("(display-mode: standalone)").matches
      ? "Aplicativo / TWA"
      : "Navegador / PWA";
  }, []);

  const savePrefs = (patch: Partial<AdminNotificationPrefs>) => {
    haptic("step");
    const next = { ...prefs, ...patch };
    try {
      writeAdminNotificationPrefs(next);
      setPrefs(next);
      setMessage("Preferência salva neste aparelho.");
      haptic("success");
      return true;
    } catch {
      setMessage("Não foi possível salvar a preferência neste aparelho. Tente novamente.");
      haptic("error");
      return false;
    }
  };

  const toggleNewOrders = async (enabled: boolean) => {
    haptic("step");
    if (!enabled) {
      if (!savePrefs({ newOrders: false })) return;
      setBusy("disable");
      setMessage("Desativando push deste aparelho…");
      window.dispatchEvent(new Event("dfl:admin-push-disable"));
      window.setTimeout(() => {
        setBusy(null);
        setMessage("Preferência local desativada. A revogação do token remoto pode demorar; confira o canal.");
        refreshStatus();
      }, 800);
      return;
    }

    if (!("Notification" in window)) {
      setMessage("Este ambiente não oferece notificações.");
      return;
    }

    setBusy("enable");
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== "granted") {
        savePrefs({ newOrders: false });
        setBusy(null);
        haptic("error");
        setMessage(result === "denied"
          ? "Bloqueado pelo Android/navegador. Libere a permissão do DFL Admin nas configurações."
          : "Permissão ainda não concedida.");
        return;
      }
      if (!savePrefs({ newOrders: true })) {
        setBusy(null);
        return;
      }
      setMessage("Sincronizando este aparelho… aguarde confirmação do servidor.");
      window.dispatchEvent(new Event("dfl:admin-push-resync"));
      if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = window.setTimeout(() => {
        syncTimeoutRef.current = null;
        setBusy(null);
        setMessage("O servidor não confirmou os avisos. Revalide o canal antes de confiar no push.");
      }, 12000);
    } catch {
      setBusy(null);
      setMessage("Falha ao pedir permissão ou iniciar sincronização.");
      haptic("error");
    }
  };

  const resync = () => {
    haptic("step");
    setBusy("sync");
    setMessage("Revalidando token e Service Worker…");
    window.dispatchEvent(new Event("dfl:admin-push-resync"));
    // O prazo serve apenas para tirar o loading em falha de rede;
    // não é confirmação fictícia de sucesso.
    if (syncTimeoutRef.current !== null) window.clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = window.setTimeout(() => {
      syncTimeoutRef.current = null;
      setBusy(null);
      setMessage("Sem confirmação de sincronização. Verifique o canal e tente novamente.");
    }, 12000);
  };

  const testNotification = () => {
    haptic("step");
    if (permission !== "granted") {
      setMessage("Primeiro permita as notificações.");
      haptic("error");
      return;
    }
    setBusy("test");
    window.dispatchEvent(new CustomEvent("dfl:admin-alert", {
      detail: {
        title: "DFL Admin · teste",
        body: "Se você recebeu este aviso, o canal local do Admin está respondendo.",
        tag: `admin-v31-test-${Date.now()}`,
        url: "/admin",
        forceVisible: true,
      },
    }));
    setMessage("Notificação de teste solicitada.");
    window.setTimeout(() => setBusy(null), 600);
  };

  if (!open) return null;

  const permissionLabel =
    permission === "granted" ? "Permitido" :
    permission === "denied" ? "Bloqueado" :
    permission === "default" ? "Não solicitado" : "Indisponível";

  const syncLabel = lastSync > 0
    ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(lastSync))
    : "Nunca sincronizado";

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className={styles.sheet} role="dialog" aria-modal="true" aria-label="Central de notificações">
        <header className={styles.header}>
          <div><span>Avisos</span><h2>Notificações</h2><p>Escolha os alertas deste aparelho e confira se o canal está saudável.</p></div>
          <button type="button" onClick={() => { haptic("step"); onClose(); }} aria-label="Fechar central"><X size={18} /></button>
        </header>

        <section className={styles.noticeList} aria-label="Avisos agora">
          <div className={styles.noticeHead}><strong>Avisos agora</strong><small>Só pedidos que precisam de ação. Quando o pedido anda, o aviso some.</small></div>
          <div className={styles.noticeFilters} role="group" aria-label="Filtrar avisos">
            {([["todos", "Todos"], ["atencao", "Pedem atenção"], ["novos", "Novos"]] as const).map(([key, label]) =>
              <button key={key} type="button" aria-pressed={noticeFilter === key} onClick={() => setNoticeFilter(key)}>{label} <b>{noticeCounts[key]}</b></button>)}
          </div>
          {notices.length === 0
            ? <p className={styles.noticeEmpty}>{allNotices.length === 0 ? "Nenhum aviso agora. Nenhum pedido está esperando ação." : "Nenhum aviso neste filtro."}</p>
            : <ul className={styles.noticeItems}>{notices.map((notice) => <li key={notice.key}>
                <button type="button" data-kind={notice.kind} disabled={!onOpenOrder} onClick={() => { haptic("step"); onClose(); onOpenOrder?.(notice.orderId, notice.tab); }}>
                  <span className={styles.noticeIcon} aria-hidden="true">{notice.kind === "atrasado" ? <CircleAlert size={22}/> : notice.kind === "agendado" ? <CalendarClock size={22}/> : notice.kind === "atencao" ? <Clock3 size={22}/> : <ShoppingBag size={22}/>}</span><span className={styles.noticeBody}><em>{NOTICE_KIND_LABEL[notice.kind]}</em><strong>{notice.title}</strong><span>{notice.detail}</span><small>{notice.when}</small></span><ChevronRight className={styles.noticeChevron} size={20} aria-hidden="true"/>
                </button></li>)}</ul>}
          {allNotices.length > MAX_NOTICES && noticeFilter === "todos" && <small className={styles.noticeMore}>Mostrando os {MAX_NOTICES} mais urgentes de {allNotices.length}.</small>}
        </section>

        <div className={styles.permission} data-state={permission}>
          <div><small>Permissão do aparelho</small><strong>{permissionLabel}</strong><span>{permission === "denied" ? "O DFL está configurado, mas o aparelho bloqueou os avisos." : permission === "granted" ? "O aparelho permite notificações do DFL Admin." : "Ao ativar novos pedidos, o sistema solicitará a permissão."}</span></div>
          <b>{permission === "granted" ? "OK" : permission === "denied" ? "!" : "…"}</b>
        </div>

        <div className={styles.preferences}>
          <Preference icon={<BellRing size={18} />} title="Novo pedido" description="Push e alerta operacional quando um pedido entra." checked={prefs.newOrders} disabled={busy !== null} onChange={(v) => void toggleNewOrders(v)} />
          <Preference icon={<PackageCheck size={18} />} title="Pedido pronto" description="Aviso local quando a cozinha libera para expedição." checked={prefs.readyOrders} disabled={busy !== null} onChange={(v) => savePrefs({ readyOrders: v })} />
          <Preference icon={<Volume2 size={18} />} title="Som e vibração" description="Alarme local para chamar atenção durante a operação." checked={prefs.soundAndVibration} disabled={busy !== null} onChange={(v) => savePrefs({ soundAndVibration: v })} />
          <Preference icon={<Moon size={18} />} title="Silêncio local: 23h às 7h" description="Silencia apenas áudio e vibração neste aparelho, no horário de Brasília. Pedidos e push remoto continuam chegando." checked={prefs.quietHours} disabled={busy !== null} onChange={(v) => savePrefs({ quietHours: v })} />
          <Preference icon={<EyeOff size={18} />} title="Prévia discreta dos avisos locais" description="Oculta nomes de clientes nos alertas locais. Não altera mensagens externas ou o histórico dos pedidos." checked={prefs.privatePreview} disabled={busy !== null} onChange={(v) => savePrefs({ privatePreview: v })} />
        </div>

        <details className={styles.diagnostics} open={permission !== "granted" || !serviceWorkerReady}>
          <summary style={{cursor:"pointer",listStyle:"none",minHeight:44,display:"flex",alignItems:"center",fontWeight:600}}>Diagnóstico do canal deste aparelho</summary>
          <div className={styles.diagTitle}><div><span>Diagnóstico</span><strong>Canal deste aparelho</strong></div><button type="button" onClick={resync} disabled={busy !== null}><RefreshCw size={14} className={busy === "sync" ? styles.spin : undefined} />{busy === "sync" ? "Verificando…" : "Revalidar"}</button></div>
          <div className={styles.diagGrid}>
            <Diagnostic icon={<Smartphone size={15} />} label="Ambiente" value={environment} ok />
            <Diagnostic icon={<ShieldCheck size={15} />} label="Permissão" value={permissionLabel} ok={permission === "granted"} />
            <Diagnostic icon={<Radio size={15} />} label="Service Worker" value={serviceWorkerReady ? "Ativo" : "Não confirmado"} ok={serviceWorkerReady} />
            <Diagnostic icon={<RefreshCw size={15} />} label="Última verificação" value={syncLabel} ok={lastSync > 0} />
          </div>
          <button type="button" className={styles.testButton} onClick={testNotification} disabled={busy !== null || permission !== "granted"}><Send size={15} />{busy === "test" ? "Enviando teste…" : "Enviar notificação de teste"}</button>
        </details>

        {message && <DflNotice surface="dark" tone={noticeTone(message)}>{message}</DflNotice>}
        <footer className={styles.footer}><span>Preferências ficam salvas neste aparelho.</span><Link className={styles.updateCenterLink} href="/admin/atualizacoes" onClick={onClose}><RefreshCw size={15}/> Atualizações</Link><button type="button" onClick={() => { haptic("step"); onClose(); }}>Concluir</button></footer>
      </section>
    </div>
  );
}

function Preference({ icon, title, description, checked, disabled, onChange }:{
  icon: React.ReactNode; title:string; description:string; checked:boolean; disabled:boolean; onChange:(value:boolean)=>void;
}) {
  return <label className={styles.preference}><span className={styles.prefIcon}>{icon}</span><span className={styles.prefCopy}><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={checked} disabled={disabled} onChange={(e)=>onChange(e.target.checked)}/><i aria-hidden="true"/></label>;
}

function Diagnostic({ icon, label, value, ok }:{icon:React.ReactNode; label:string; value:string; ok:boolean}) {
  return <div className={styles.diagnostic} data-ok={ok}><span className={styles.diagIcon}>{icon}</span><i/><span><small>{label}</small><strong>{value}</strong></span></div>;
}
