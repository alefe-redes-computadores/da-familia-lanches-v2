"use client";

import { useUserProfile } from "@/hooks/useUserProfile";
import { saveUserAddresses } from "@/lib/userProfile";
import { addressOfOrder } from "@/lib/savedAddresses";
import { MessageCircle, MapPin, Truck } from "lucide-react";
import { useState } from "react";
import { useAuthStore } from "@/store/auth.store";
import { redeliveryCopy, type RedeliveryView } from "@/lib/redelivery";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./RedeliveryBox.module.css";
import { DflContextAction } from "@/components/ui/DflButton";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Nova tentativa dentro do acompanhamento: pedir, esperar a loja e, se houver taxa, aceitar antes de sair. */
export function RedeliveryBox({ orderId, trackingKey, view, address, total, paid = false, publicLink = false, publicSessionKey, underIssue = false, help = false, onChange }: { orderId: string; trackingKey?: string; view: RedeliveryView; address?: string; total?: number; paid?: boolean; publicLink?: boolean; publicSessionKey?: string; /** O cartão acima já diz que a entrega não saiu: não repetir o título. */ underIssue?: boolean; help?: boolean; onChange?: (next: RedeliveryView) => void }) {
  const user = useAuthStore((state) => state.currentUser);
  const { profile } = useUserProfile(user);
  // Guardar a referência no endereço salvo é opcional e só acontece com a marcação do cliente.
  const saved = user && address ? addressOfOrder(profile?.addresses ?? [], address) : null;
  const [keep, setKeep] = useState(false);
  // Pelo link público a ação só vale com os 4 últimos números do telefone do pedido.
  const [digits, setDigits] = useState("");
  const [sent, setSent] = useState<RedeliveryView | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [dropLocation, setDropLocation] = useState(false);
  const [locating, setLocating] = useState<"" | "asking" | "failed">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Pelo link, "não existe mais" quer dizer que a loja encerrou a tentativa: a oferta antiga sai da tela.
  const [ended, setEnded] = useState(false);
  // A resposta do servidor vale até a leitura do pedido alcançar a mesma versão.
  const current = sent && sent.version > view.version ? sent : view;
  const copy = redeliveryCopy(current);

  const send = async (body: Record<string, unknown>) => {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if(publicLink) headers["x-dfl-tracking-session"]=publicSessionKey||"";
       if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
      const response = await fetch(publicLink ? "/acompanhar/api/redelivery" : "/api/customer/redelivery", { method: "POST", headers, cache: "no-store", signal: AbortSignal.timeout(15000), body: JSON.stringify(publicLink ? { phoneLast4: digits, ...body } : { orderId, ...(user ? {} : { trackingKey }), ...body }) });
      const data = await response.json().catch(() => null) as { ok?: boolean; redelivery?: RedeliveryView | null } | null;
      if (publicLink && response.status === 404) { setEnded(true); return; }
      if (!response.ok || !data?.ok) throw Error(response.status === 409 ? "changed" : response.status === 403 ? "phone" : response.status === 429 ? "blocked" : "failed");
      if (data.redelivery) { setSent(data.redelivery); onChange?.(data.redelivery); }
      setOpen(false);
      if (keep && saved && user && typeof body.reference === "string" && body.reference.trim()) {
        await saveUserAddresses(user, (profile?.addresses ?? []).map((a) => a.id === saved.id ? { ...a, reference: String(body.reference).trim() } : a)).catch(() => setError("Pedido enviado, mas não consegui guardar a referência no seu endereço."));
      }
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : "";
      setError(reason === "changed" ? "A situação mudou. Atualize o pedido e confira de novo." : reason === "phone" ? "Os números não conferem com o telefone do pedido." : reason === "blocked" ? "Muitas tentativas. Fale com a loja para combinar a nova entrega." : "Não consegui confirmar o envio. Tente de novo ou fale com a loja.");
    } finally { setBusy(false); }
  };
  const locate = () => {
    if (!navigator.geolocation) { setLocating("failed"); return; }
    setLocating("asking");
    navigator.geolocation.getCurrentPosition(
      (position) => { setLocation({ lat: position.coords.latitude, lng: position.coords.longitude }); setLocating(""); },
      () => setLocating("failed"), { enableHighAccuracy: true, timeout: 10000 });
  };

  if (ended) return <section className={styles.box} aria-live="polite">
    <div className={styles.head}><span className={styles.icon} aria-hidden="true"><Truck size={22} strokeWidth={1.8}/></span><span><strong>A loja encerrou essa tentativa</strong><p>Nada foi cobrado por este toque. Fale com a loja para combinar o que fazer.</p></span></div>
    <DflContextAction surface="light" icon={MessageCircle} href={businessWhatsAppUrl("Oi! Quero falar sobre a entrega do meu pedido.")} target="_blank" rel="noreferrer">Falar com a loja</DflContextAction>
  </section>;

  return <section className={styles.box} aria-live="polite">
    {underIssue && current.state === "offer" ? <p>{copy.text}</p> : <div className={styles.head}><span className={styles.icon} aria-hidden="true"><Truck size={22} strokeWidth={1.8}/></span><span><strong>{copy.title}</strong><p>{copy.text}</p></span></div>}
    {address && !open && (current.state === "offer" || current.state === "fee_pending") && <div className={styles.addressRow}><MapPin size={18} strokeWidth={1.8} aria-hidden="true"/><span><small>Endereço de entrega</small>{address}</span></div>}
    {current.locationConfirmed && <p className={styles.sent}>A loja confirmou a localização que você enviou.</p>}
    {current.state === "waiting" && current.sent && <p className={styles.sent}>Informações enviadas: {[current.sent.note, current.sent.reference, current.sent.located ? "localização" : ""].filter(Boolean).join(" · ")}</p>}
    {(current.state === "fee_pending" || current.state === "fee_accepted" || current.state === "fee_paid") && typeof total === "number" && current.feeCents ? <>
      <dl className={styles.values}>
        <div><dt>Pedido original</dt><dd>{money(total)}</dd></div>
        {paid && <div data-paid="true"><dt>Pagamento confirmado</dt><dd>{money(current.state === "fee_paid" ? total + current.feeCents / 100 : total)}</dd></div>}
        <div><dt>Nova taxa de entrega</dt><dd>+ {money(current.feeCents / 100)}</dd></div>
        {current.state === "fee_paid"
          ? <div data-total="true"><dt>Total atualizado</dt><dd>{money(total + current.feeCents / 100)}</dd></div>
          : paid
          ? <div data-total="true"><dt>{current.state === "fee_pending" ? "A pagar se aceitar" : "Valor adicional a pagar"}</dt><dd>{money(current.feeCents / 100)}</dd></div>
          : <div data-total="true"><dt>{current.state === "fee_pending" ? "Total do pedido se aceitar" : "Total do pedido com a taxa"}</dt><dd>{money(total + current.feeCents / 100)}</dd></div>}
      </dl>
      {current.state === "fee_paid"
        ? paid && <p className={styles.sent}>Nenhum valor pendente.</p>
        : <p className={styles.sent}>{paid ? "Você não precisa pagar o pedido de novo." : "Se você já pagou o pedido, falta só a nova taxa. Na dúvida, fale com a loja."}</p>}
    </> : null}
    {(current.state === "declined" || current.state === "refused") && <DflContextAction surface="light" icon={MessageCircle} href={businessWhatsAppUrl(publicLink ? "Oi! Quero combinar uma nova tentativa do meu pedido." : `Oi! Quero combinar uma nova tentativa do pedido #${orderId.slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</DflContextAction>}
    {current.state === "fee_pending" && <>{publicLink && <label>4 últimos números do telefone do pedido<input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" value={digits} onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, 4))} /></label>}<button type="button" className={styles.primary} disabled={busy || (publicLink && digits.length !== 4)} onClick={() => void send({ action: "accept_fee", version: current.version, feeCents: current.feeCents })}>{busy ? "Enviando…" : "Aceitar a taxa"}</button>
      <DflContextAction surface="light" icon={MessageCircle} href={businessWhatsAppUrl(publicLink ? "Oi! Tenho uma dúvida sobre a nova taxa do meu pedido." : `Oi! Tenho uma dúvida sobre a nova taxa do pedido #${orderId.slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</DflContextAction></>}
    {(current.state === "offer" || current.state === "waiting" || current.state === "declined") && !open &&
      <button type="button" className={current.state === "offer" ? styles.primary : styles.secondary} onClick={() => { setNote(current.sent?.note ?? ""); setReference(current.sent?.reference ?? ""); setLocation(null); setDropLocation(false); setOpen(true); }}>{current.state === "offer" ? "Pedir nova tentativa" : current.state === "waiting" ? "Completar o recado" : "Pedir de novo"}</button>}
    {help && !open && current.state === "offer" && <DflContextAction surface="light" icon={MessageCircle} href={businessWhatsAppUrl(`Oi! Quero falar sobre a entrega do pedido #${orderId.slice(-8).toUpperCase()}.`)} target="_blank" rel="noreferrer">Falar com a loja</DflContextAction>}
    {open && <form onSubmit={(event) => { event.preventDefault(); // Só vai o que mudou: campo intocado preserva o que já foi enviado; apagar um campo preenchido remove de propósito.
      const before = current.sent;
      // Depois da recusa, repetir o mesmo recado não reabre o pedido: avisa em vez de fechar sem acontecer nada.
      if (current.state === "declined" && note === (before?.note ?? "") && reference === (before?.reference ?? "") && !location && !dropLocation) { setError("A loja já respondeu este recado. Mude o recado ou a referência para pedir de novo, ou fale com a loja."); return; }
      void send({ action: "request",
        ...(note !== (before?.note ?? "") ? { note } : {}), ...(reference !== (before?.reference ?? "") ? { reference } : {}),
        ...(location ? { location } : dropLocation ? { location: null } : {}) });
    }}>
      {publicLink && <label>4 últimos números do telefone do pedido<input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required autoComplete="off" value={digits} onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, 4))} /></label>}
      {address && <p className={styles.address}><span>Endereço informado</span>{address}</p>}
      <label>Recado para a entrega (opcional)<textarea value={note} maxLength={240} rows={2} onChange={(event) => setNote(event.target.value)} /></label>
      <label>Ponto de referência (opcional)<input value={reference} maxLength={160} onChange={(event) => setReference(event.target.value)} /></label>
      {saved && reference.trim() && reference.trim() !== saved.reference && <label className={styles.keep}><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} />Guardar esta referência no endereço {saved.label}</label>}
      {current.sent?.located && !location ? <button type="button" className={styles.secondary} aria-pressed={dropLocation} onClick={() => setDropLocation(!dropLocation)}>{dropLocation ? "Localização será removida · manter" : "Localização já enviada · remover"}</button> : null}
      <button type="button" className={styles.secondary} disabled={locating === "asking"} onClick={location ? () => setLocation(null) : () => { setDropLocation(false); locate(); }}>{location ? "Localização incluída · tirar" : locating === "asking" ? "Buscando localização…" : current.sent?.located ? "Atualizar localização" : "Incluir minha localização"}</button>
      {locating === "failed" && <p>Não consegui pegar a localização. O pedido pode ser enviado sem ela.</p>}
      <button type="submit" className={styles.primary} disabled={busy}>{busy ? "Enviando…" : "Enviar pedido"}</button>
      <p>A loja confirma se a nova tentativa é possível.</p>
    </form>}
    {error && <p className={styles.error} role="alert">{error}</p>}
  </section>;
}
