"use client";
import { useCallback, useEffect, useState } from "react";
import { auth } from "@/lib/firebaseAuth";
import { DflButton } from "@/components/ui/DflButton";
import { centsLabel, type EntregasSummary } from "@/lib/entregasSummary";
import styles from "@/components/layout/RelatoriosAdmin.module.css";

/** Acertos calculados pelo Entregas, no mesmo período dos relatórios. */
export function EntregasSettlement({ from, to, all = false }: { from: string; to: string; all?: boolean }) {
  const [state, setState] = useState<{ summary?: EntregasSummary; error?: string }>({});
  const load = useCallback(async (signal?: AbortSignal) => {
    setState({});
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("UNAUTHORIZED");
      const response = await fetch(`/api/admin/reports/entregas?${all ? "all=1" : `from=${from}`}&to=${to}`, { headers: { authorization: `Bearer ${token}` }, cache: "no-store", signal });
      const data = await response.json().catch(() => null) as { ok?: boolean; summary?: EntregasSummary; error?: string } | null;
      setState(data?.ok && data.summary ? { summary: data.summary } : { error: data?.error || "ENTREGAS_UNAVAILABLE" });
    } catch { if (!signal?.aborted) setState({ error: "ENTREGAS_UNAVAILABLE" }); }
  }, [from, to, all]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  const { summary, error } = state;
  return <section className={styles.panel}>
    <header><div><h3>Entregas e acertos</h3></div>{summary && !summary.complete ? <small>parcial</small> : null}</header>
    {summary && all ? <p>Todo o histórico, desde {summary.from.split("-").reverse().join("/")}.</p> : null}
    {!summary && !error ? <p role="status">Consultando o Entregas…</p> : null}
    {error ? <><p role="status">{error === "NOT_AVAILABLE_YET" ? "O Entregas ainda não publica este resumo." : error === "ALL_NOT_SUPPORTED" || error === "TOO_LARGE" ? "O total de todo o histórico não está disponível no Entregas. Escolha um período menor; nenhum recorte é mostrado como total." : "Não consegui consultar o Entregas agora. Nenhum valor foi presumido."}</p>
      <DflButton onClick={() => void load()}>Consultar de novo</DflButton></> : null}
    {summary ? <>
      <div className={styles.stats}>
        {([["Taxas cobradas dos clientes", summary.totals.feesCents], ["Remuneração bruta registrada", summary.totals.driverPayCents], ["Diárias (parte fixa)", summary.totals.dailyCents], ["Parte variável da remuneração", summary.totals.variableCents ?? null], ["Acréscimos do acerto", summary.totals.additionsCents ?? null], ["Líquido dos acertos registrados", summary.totals.netSettlementCents ?? null], ["Troco devolvido", summary.totals.changeCents],
          ["Recebido em Pix", summary.totals.collectedCents.pix], ["Recebido em dinheiro", summary.totals.collectedCents.dinheiro], ["Recebido em cartão", summary.totals.collectedCents.cartao], ["Remuneração sem acerto registrado", summary.totals.pendingSettlementCents]] as const)
          .map(([name, value]) => <div key={name}><span>{name}</span><b>{centsLabel(value)}</b></div>)}
      </div>
      <p>Diária e parte variável compõem a remuneração bruta; acréscimos e abatimentos compõem o acerto. Os valores não devem ser somados novamente.</p>
      <div className={styles.ranking}>{summary.drivers.length ? summary.drivers.map((driver, index) => <div key={`${driver.name}-${index}`}>
        <span>{driver.name}{driver.deliveries === null ? "" : ` · ${driver.deliveries} ${driver.deliveries === 1 ? "entrega" : "entregas"}`}{driver.settled === false ? " · a acertar" : driver.settled ? " · acerto registrado" : ""}</span>
        <b>{centsLabel(driver.totalCents)}</b>
      </div>) : <p>Nenhum acerto de motoboy no período.</p>}</div>
    </> : null}
  </section>;
}
