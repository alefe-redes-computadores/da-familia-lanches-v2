"use client";

import { useState } from "react";
import { useAuthStore } from "@/store/auth.store";
import { redeliveryCopy, type RedeliveryView } from "@/lib/redelivery";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./RedeliveryBox.module.css";

/** Nova tentativa dentro do acompanhamento: pedir, esperar a loja e, se houver taxa, aceitar antes de sair. */
export function RedeliveryBox({ orderId, trackingKey, view, onChange }: { orderId: string; trackingKey?: string; view: RedeliveryView; onChange?: (next: RedeliveryView) => void }) {
  const user = useAuthStore((state) => state.currentUser);
  const [sent, setSent] = useState<RedeliveryView | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [dropLocation, setDropLocation] = useState(false);
  const [locating, setLocating] = useState<"" | "asking" | "failed">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A resposta do servidor vale até a leitura do pedido alcançar a mesma versão.
  const current = sent && sent.version > view.version ? sent : view;
  const copy = redeliveryCopy(current);

  const send = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
      const response = await fetch("/api/customer/redelivery", { method: "POST", headers, cache: "no-store", signal: AbortSignal.timeout(15000), body: JSON.stringify({ orderId, ...(user ? {} : { trackingKey }), ...body }) });
      const data = await response.json().catch(() => null) as { ok?: boolean; redelivery?: RedeliveryView | null } | null;
      if (!response.ok || !data?.ok) throw Error(response.status === 409 ? "changed" : "failed");
      if (data.redelivery) { setSent(data.redelivery); onChange?.(data.redelivery); }
      setOpen(false);
    } catch (failure) {
      setError(failure instanceof Error && failure.message === "changed" ? "A situação mudou. Atualize o pedido e confira de novo." : "Não consegui confirmar o envio. Tente de novo ou fale com a loja.");
    } finally { setBusy(false); }
  };
  const locate = () => {
    if (!navigator.geolocation) { setLocating("failed"); return; }
    setLocating("asking");
    navigator.geolocation.getCurrentPosition(
      (position) => { setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }); setLocating(""); },
      () => setLocating("failed"), { enableHighAccuracy: true, timeout: 10000 });
  };

  return <section className={styles.box} aria-live="polite">
    <strong>{copy.title}</strong>
    <p>{copy.text}</p>
    {(current.state === "declined" || current.state === "refused") && <a className={styles.secondary} href={businessWhatsAppUrl(`Oi! Quero combinar uma nova tentativa do pedido #${orderId.slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</a>}
    {current.state === "fee_pending" && <button type="button" className={styles.primary} disabled={busy} onClick={() => void send({ action: "accept_fee", version: current.version, feeCents: current.feeCents })}>{busy ? "Enviando…" : "Aceitar a taxa"}</button>}
    {(current.state === "offer" || current.state === "waiting" || current.state === "declined") && !open &&
      <button type="button" className={current.state === "offer" ? styles.primary : styles.secondary} onClick={() => { setNote(current.sent?.note ?? ""); setReference(current.sent?.reference ?? ""); setLocation(null); setDropLocation(false); setOpen(true); }}>{current.state === "offer" ? "Pedir nova tentativa" : current.state === "waiting" ? "Completar o recado" : "Pedir de novo"}</button>}
    {open && <form onSubmit={(event) => { event.preventDefault(); // Só vai o que mudou: campo intocado preserva o que já foi enviado; apagar um campo preenchido remove de propósito.
      const before = current.sent;
      void send({ action: "request",
        ...(note !== (before?.note ?? "") ? { note } : {}), ...(reference !== (before?.reference ?? "") ? { reference } : {}),
        ...(location ? { location } : dropLocation ? { location: null } : {}) });
    }}>
      <label>Recado para a entrega (opcional)<textarea value={note} maxLength={240} rows={2} onChange={(event) => setNote(event.target.value)} /></label>
      <label>Ponto de referência (opcional)<input value={reference} maxLength={160} onChange={(event) => setReference(event.target.value)} /></label>
      {current.sent?.located && !location ? <button type="button" className={styles.secondary} aria-pressed={dropLocation} onClick={() => setDropLocation(!dropLocation)}>{dropLocation ? "Localização será removida · manter" : "Localização já enviada · remover"}</button> : null}
      <button type="button" className={styles.secondary} disabled={locating === "asking"} onClick={location ? () => setLocation(null) : () => { setDropLocation(false); locate(); }}>{location ? "Localização incluída · tirar" : locating === "asking" ? "Buscando localização…" : current.sent?.located ? "Atualizar localização" : "Incluir minha localização"}</button>
      {locating === "failed" && <p>Não consegui pegar a localização. O pedido pode ser enviado sem ela.</p>}
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Enviando…" : "Enviar pedido"}</button>
    </form>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
