"use client";

import { confirmAction } from "@/components/ui/confirmAction";
import { useCallback, useEffect, useState } from "react";
import { HISTORY_EVENT, historyRequest } from "@/lib/changeHistoryClient";
import type { ChangeDetail, HistoryTarget } from "@/lib/changeHistory";
import styles from "./AdminInsights.module.css";

type Entry = { id: string; at: number; by: string; fields: string[]; changes?: ChangeDetail[]; undone: boolean; reversible: boolean };
const when = (at: number) => (at ? new Date(at).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "agora");

export function ChangeHistory({ target, onReverted }: { target: HistoryTarget; onReverted: () => void }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    historyRequest(`/api/admin/history?target=${target}`).then((data) => { setEntries(data.entries); setMessage(""); }).catch(() => setMessage("Não consegui carregar o histórico agora."));
  }, [target]);
  useEffect(() => {
    if (!open) return;
    load();
    const refresh = (event: Event) => { if ((event as CustomEvent).detail === target) load(); };
    window.addEventListener(HISTORY_EVENT, refresh);
    return () => window.removeEventListener(HISTORY_EVENT, refresh);
  }, [open, load, target]);
  const undo = async (entry: Entry) => {
    if (busy || !(await confirmAction({ title: "Desfazer mudança?", text: `Volta ao que era antes (${entry.fields.join(", ")}). Vale para o Site na hora.`, confirm: "Desfazer" }))) return;
    setBusy(true);
    try {
      await historyRequest("/api/admin/history", { action: "revert", target, id: entry.id });
      setMessage("Mudança desfeita."); load(); onReverted();
    } catch (error) {
      setMessage(error instanceof Error && error.message === "CHANGED_SINCE" ? "Houve outra mudança depois desta; nada foi alterado." : "Não foi possível desfazer. Nada foi alterado.");
    } finally { setBusy(false); }
  };
  return (
    <details data-dfl-fold="" className={styles.fold} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary><strong>Histórico de alterações</strong><span>ver e desfazer</span></summary>
      {entries && !entries.length && <p className={styles.note}>Nenhuma mudança registrada ainda. O histórico começa a partir de agora.</p>}
      {entries?.length ? (
        <ul className={styles.history}>
          {entries.map((entry) => (
            <li key={entry.id}>
              <div>
                <small>{when(entry.at)} · {entry.by.split("@")[0]}{entry.undone ? " · desfeita" : ""}</small>
                {entry.changes?.length ? entry.changes.map((change) => (
                  <p key={change.label}><b>{change.label}</b>{change.from !== null && <span><s>{change.from}</s> → {change.to}</span>}</p>
                )) : <p><b>Primeira configuração registrada</b></p>}
              </div>
              {entry.reversible && <button type="button" disabled={busy} onClick={() => void undo(entry)}>Desfazer</button>}
            </li>
          ))}
        </ul>
      ) : null}
      {message && <p className={styles.note} role="status">{message}</p>}
    </details>
  );
}
