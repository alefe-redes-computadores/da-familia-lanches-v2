'use client';
import { confirmAction } from "@/components/ui/confirmAction";
import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { AdminAuthGate } from '@/components/admin/AdminAuthGate';
import { DflToast, type DflToastTone } from '@/components/ui/DflToast';
import { BUILD_SHA } from '@/lib/buildInfo';
import { HmlTestAdmins } from './HmlTestAdmins';
import { CheckCircle2, Circle } from 'lucide-react';
import styles from './HmlCenter.module.css';

type Status = { ok: boolean; ready: boolean; integration?: { configured: boolean; enabled: boolean; automationAccess: boolean; queue: { pending: number; failed: number; dead: number; sent: number } }; reason?: string; version?: { sha: string; env: string; adminProject: string | null; clientProject: string | null }; accounts?: { uid: string; email: string }[]; synthetic?: Record<string, number>; catalog?: Record<string, number>; readOnly?: boolean; foreign?: Record<string, number>; foreignDetails?: { collection: string; ref: string; createdAt: string | null; origin: string; beforeMark?: boolean; whatsappConsent: boolean }[]; collections?: string[]; scenarios?: { id: string; label: string; ready: boolean }[]; tracking?: { state: string; note: string } };

// O motivo técnico continua visível nos detalhes; a pessoa lê o que aconteceu.
const BLOCKED: Record<string, string> = {
  FLAG_OFF: 'a preparação de dados está desligada neste ambiente',
  BUILD_NOT_HML: 'esta versão não foi publicada como homologação',
  CLIENT_PROJECT_NOT_HML: 'o navegador não está ligado à base de testes',
  ADMIN_PROJECT_NOT_HML: 'o servidor não está ligado à base de testes',
  PRODUCTIVE_INTEGRATION_CONFIGURED: 'há uma integração de produção configurada',
};
const maskEmailLocal = (v: string) => { const [u = '', d = ''] = v.split('@'); return u ? `${u.slice(0, 2)}***@${d}` : ''; };

export function HmlCenter() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [status, setStatus] = useState<Status | null>(null);
  const [uid, setUid] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [denied, setDenied] = useState(false);
  const [toast, setToast] = useState<{ tone: DflToastTone; title: string; message?: string } | null>(null);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { if (toast?.tone !== 'success') return; const t = setTimeout(() => setToast(null), 9000); return () => clearTimeout(t); }, [toast]);
  const call = useCallback(async (body: Record<string, unknown>) => {
    if (!user) return null;
    setBusy(true); setMsg('');
    if (body.action !== 'status') setToast({ tone: 'progress', title: 'Executando…', message: 'Aguarde a confirmação; não feche a tela.' });
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/internal/hml-seed', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (body.action === 'status') setDenied(res.status === 401 || res.status === 403 ? res.status === 401 : false);
      if (!res.ok) { const why = `${data.reason || data.error || res.status}`; setMsg(`Não foi possível (${why}).`); if (body.action !== 'status') setToast({ tone: 'error', title: 'Não foi possível concluir', message: `Motivo: ${why}. Nada foi alterado além do que já aparece no Estado.` }); }
      return data;
    } finally { setBusy(false); }
  }, [user]);
  const refresh = useCallback(async () => { const d = await call({ action: 'status' }); if (d?.ok) setStatus(d); }, [call]);
  useEffect(() => { if (user) void refresh(); }, [user, refresh]);
  const run = async (body: Record<string, unknown>, ok: string, confirmText?: string) => {
    if (confirmText && !(await confirmAction({ title: "Confirmar na homologação", text: confirmText, confirm: "Continuar" }))) return;
    const d = await call(body);
    if (d?.ok) {
      const counts = d.synthetic ? Object.entries(d.synthetic as Record<string, number>).map(([k, v]) => `${k} ${v}`).join(' · ') : '';
      const wrote = typeof d.written === 'number' ? `${d.written} documentos gravados. ` : '';
      setMsg(ok); setToast({ tone: 'success', title: ok, message: `${wrote}${counts ? `Sintéticos agora: ${counts}.` : ''}`.trim() || undefined });
      await refresh();
    } else if (!d) setToast({ tone: 'error', title: 'Sem resposta do servidor', message: 'Verifique a conexão e confira o Estado antes de repetir.' });
  };
  if (user === undefined) return <main className={styles.page}><p>Carregando…</p></main>;
  if (!user) return <AdminAuthGate />;
  if (denied) return (
    <main className={styles.page}>
      <h1>Centro de Homologação</h1>
      <section className={styles.card}>
        <h2>Esta conta não administra o Centro</h2>
        <p>Você entrou como <b>{user.email ? maskEmailLocal(user.email) : 'conta de teste'}</b>. Para ver cenários e evidências, o proprietário precisa tocar em <b>Liberar no Admin</b> para este e-mail (login Google). Preparar, restaurar e apagar continuam só com ele.</p>
        <ul>
          <li>Ambiente: <b>Homologação isolada (HML)</b> · dados fictícios</li>
          <li>Versão em execução: <b>{BUILD_SHA ? BUILD_SHA.slice(0, 12) : 'indisponível neste build'}</b></li>
          <li>Se esta conta deveria ser administradora, avise o proprietário; nenhuma permissão foi alterada.</li>
        </ul>
      </section>
    </main>
  );
  const ready = status?.ready === true;
  const readOnly = status?.readOnly === true;
  const reg = (status?.accounts || []).some(a => a.uid === uid.trim());
  return (
    <main className={styles.page}>
      <h1>Centro de Homologação</h1>
      <p className={styles.note}>Ambiente de teste isolado. Dados fictícios; nada aqui envia mensagem, cobra ou toca a produção.</p>
      <section className={styles.card}>
        <h2>Estado</h2>
        {!status ? <p>Consultando…</p> : (
          <>
            <p className={styles.state} data-ready={ready}>{ready ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}<b>{ready ? 'Preparação pronta' : `Preparação bloqueada: ${BLOCKED[status.reason || ''] ?? 'confira os detalhes técnicos'}`}</b></p>
            <ul>
              <li>Ambiente: <b>{ready ? 'Homologação isolada (HML)' : 'não liberado'}</b> · versão <b>{status.version?.sha}</b></li>
              {status.foreign && <li>Documentos não fictícios (nunca alterados): {Object.entries(status.foreign).map(([k, v]) => `${k} ${v}`).join(' · ')}{(status.foreignDetails?.filter((e) => e.beforeMark).length ?? 0) > 0 ? ` — ${status.foreignDetails?.filter((e) => e.beforeMark).length} são compras de conta de teste feitas antes de a marca existir` : ''}{Object.values(status.foreign).reduce((a, b) => a + b, 0) > (status.foreignDetails?.filter((e) => e.beforeMark).length ?? 0) ? ' — atenção: existem dados que não são de teste; o reset não os toca' : ''}</li>}
              {status.catalog && <li>Cardápio publicado: {status.catalog.CatalogoProdutos} produtos · {status.catalog.CatalogoAdicionais} adicionais · {status.catalog.CatalogoCategorias} categorias</li>}
              {status.synthetic && <li>Dados sintéticos: {Object.entries(status.synthetic).map(([k, v]) => `${k} ${v}`).join(' · ')} <small>(o total de pedidos inclui os que não são da conta de teste; na conta aparecem só os dela)</small></li>}
              {status.tracking && <li>Acompanhamento: <b>{({ off: 'desligado', incomplete: 'incompleto', ready: 'ligado' } as Record<string, string>)[status.tracking.state] ?? status.tracking.state}</b> — {status.tracking.note}</li>}
              {status.integration && <li>Envio ao Entregas: <b>{status.integration.configured && status.integration.enabled ? 'ligado' : status.integration.configured ? 'configurado, mas desligado' : 'sem configuração'}</b> — acesso automático {status.integration.automationAccess ? 'configurado' : 'ausente'}; fila: {status.integration.queue.sent} enviados, {status.integration.queue.pending} aguardando, {status.integration.queue.failed} com falha, {status.integration.queue.dead} desistidos. Falha não é reenviada sozinha na homologação.</li>}
            </ul>
            <details className={styles.details}>
              <summary>Detalhes técnicos</summary>
              <ul>
                {status.foreignDetails?.map((entry) => <li key={`${entry.collection}-${entry.ref}`}>Sem marca: {entry.collection} final {entry.ref} · {entry.origin}{entry.beforeMark ? ' · anterior à marca' : ''}{entry.createdAt ? ` · ${new Date(entry.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}` : ''}{entry.whatsappConsent ? ' · aceitou avisos' : ''}</li>)}
                <li>Base do servidor: {status.version?.adminProject} · do navegador: {status.version?.clientProject}</li>
                {status.collections && <li>Coleções existentes: {status.collections.join(', ') || 'nenhuma'}</li>}
                {!ready && <li>Motivo informado: {status.reason}</li>}
              </ul>
            </details>
          </>
        )}
      </section>
      {ready && <section className={styles.card}>
        <h2>Cenários</h2>
        <ul className={styles.scenarios}>{(status?.scenarios || []).map(s => <li key={s.id} data-ready={s.ready}>{s.ready ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}<span>{s.label}</span><small>{s.ready ? 'pronto' : 'a preparar'}</small></li>)}</ul>
      </section>}
      {readOnly && <p className={styles.note}>Conta de teste: leitura dos cenários e evidências. Preparar, restaurar, apagar e liberar acessos ficam com o proprietário.</p>}
      {ready && !readOnly && <section className={styles.card}>
        <h2>Conta fictícia de cliente</h2>
        <ul>{(status?.accounts || []).map(a => <li key={a.uid}>{a.email} · {a.uid}</li>)}{!(status?.accounts || []).length && <li>Nenhuma conta cadastrada.</li>}</ul>
        <label className={styles.field}>UID da conta (Firebase → Authentication)
          <input value={uid} onChange={e => setUid(e.target.value)} placeholder="cole o UID aqui" autoComplete="off" />
        </label>
        <button disabled={busy || uid.trim().length < 6} onClick={() => run({ action: 'register-account', customerUid: uid.trim() }, 'Conta cadastrada para homologação.')}>Cadastrar como conta de homologação</button>
      </section>}
      {ready && !readOnly && <section className={styles.card}>
        <h2>Dados de teste</h2>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={busy} onClick={() => run({ action: 'seed', ...(reg ? { customerUid: uid.trim() } : {}) }, 'Dados de teste preparados.')}>Preparar dados</button>
          <button disabled={busy} onClick={() => run({ action: 'seed-catalog' }, 'Cardápio fictício publicado.')}>Carregar cardápio fictício</button>
          <button disabled={busy} onClick={() => run({ action: 'reset', reseed: true, ...(reg ? { customerUid: uid.trim(), includeJourneyOrders: true } : {}) }, 'Cenários restaurados.', 'Restaurar cenários? Apaga só dados sintéticos e os pedidos da conta cadastrada.')}>Restaurar cenários</button>
          <button disabled={busy} className={styles.danger} onClick={() => run({ action: 'reset', ...(reg ? { customerUid: uid.trim(), includeJourneyOrders: true } : {}) }, 'Reset concluído.', 'Apagar os dados sintéticos de homologação? A conta cadastrada mantém o login.')}>Reset seguro</button>
        </div>
        {!reg && <p className={styles.note}>Para apagar também os pedidos feitos pela conta de teste, cadastre o UID dela acima.</p>}
      </section>}
      {ready && !readOnly && <HmlTestAdmins />}
      {msg && <p role="status" className={styles.msg}>{msg}</p>}
      {toast && <div className={styles.toastHost}><DflToast tone={toast.tone} title={toast.title} message={toast.message} onClose={toast.tone === 'progress' ? undefined : () => setToast(null)} /></div>}
    </main>
  );
}
