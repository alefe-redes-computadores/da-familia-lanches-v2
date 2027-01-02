"use client";
import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { HML_ADMINS_COLLECTION, hmlAdminActive, normalizeAdminEmail } from '@/lib/hmlAdmin';
import styles from './HmlCenter.module.css';

// Só o proprietário consegue gravar (regras do Firebase de homologação). Revogar mantém o registro, desligado.
export function HmlTestAdmins() {
  const [list, setList] = useState<{ email: string; active: boolean }[]>([]);
  const [email, setEmail] = useState('musehomologacao@gmail.com');
  const [message, setMessage] = useState('');
  useEffect(() => onSnapshot(collection(db, HML_ADMINS_COLLECTION),
    (snap) => setList(snap.docs.map((d) => ({ email: d.id, active: hmlAdminActive(d.data()) }))),
    () => setMessage('Não consegui ler as liberações. Publique as regras novas da homologação e recarregue.')), []);
  const set = async (address: string, active: boolean) => {
    setMessage('');
    try {
      await setDoc(doc(db, HML_ADMINS_COLLECTION, normalizeAdminEmail(address)), { active, updatedAt: serverTimestamp() });
      setMessage(active ? 'Conta liberada no Admin da homologação.' : 'Acesso retirado.');
    } catch { setMessage('Não foi possível salvar. Publique as regras novas da homologação e tente de novo.'); }
  };
  return <section className={styles.card}>
    <h2>Contas de teste no Admin</h2>
    <p className={styles.note}>Vale só na homologação, com login Google. A conta liberada consulta, cancela e avança pedidos. Não envia mensagem nem cobra, e não muda nada na produção.</p>
    <ul>{list.map((a) => <li key={a.email}>{a.email} · <b>{a.active ? 'liberada' : 'sem acesso'}</b> <button type="button" onClick={() => void set(a.email, !a.active)}>{a.active ? 'Retirar acesso' : 'Liberar de novo'}</button></li>)}{!list.length && <li>Nenhuma conta liberada.</li>}</ul>
    <label className={styles.field}>E-mail Google da conta de teste<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" /></label>
    <button type="button" disabled={!email.includes('@')} onClick={() => void set(email, true)}>Liberar no Admin</button>
    {message && <p role="status" className={styles.msg}>{message}</p>}
  </section>;
}
