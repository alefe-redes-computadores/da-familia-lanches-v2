"use client";
/** Antecipar o Pix é opção do cliente, na confirmação e depois em "Meus pedidos". Copiar a chave ou avisar que
 * pagou nunca confirma o recebimento: o aviso só abre a conferência da loja. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, MessageCircle, QrCode } from "lucide-react";
import { DflButton, DflContextAction } from "./DflButton";
import { DflNotice } from "./DflNotice";
import { copyConfirmedText } from "@/lib/copyConfirmedText";
import { readGuestOrders } from "@/lib/guestContinuity";
import { useAuthStore } from "@/store/auth.store";
import { haptic } from "@/lib/haptics";
import styles from "./PixAdvance.module.css";

/** O aviso continua valendo ao reabrir o pedido neste aparelho, antes mesmo de o servidor devolver o registro. */
const toldKey = (orderId: string) => `dfl:pix-avisado:${orderId}`;
const wasTold = (orderId?: string) => { try { return Boolean(orderId && window.localStorage.getItem(toldKey(orderId))); } catch { return false; } };
const TOLD_EVENT = "dfl:pix-avisado";
const rememberTold = (orderId: string) => { try { window.localStorage.setItem(toldKey(orderId), "1"); } catch { /* armazenamento opcional */ } window.dispatchEvent(new Event(TOLD_EVENT)); };

/** Depois do aviso, nenhuma outra linha da tela pode continuar mandando pagar ao receber. */
export function usePixTold(orderId?: string, informed = false) {
  const [told, setTold] = useState(informed);
  useEffect(() => {
    const read = () => setTold(informed || wasTold(orderId));
    read(); window.addEventListener(TOLD_EVENT, read);
    return () => window.removeEventListener(TOLD_EVENT, read);
  }, [orderId, informed]);
  return told;
}
export const PIX_TOLD_LINE = "Aviso de pagamento enviado. Aguarde a loja conferir antes de pagar de novo.";

/** Linha de "Meus pedidos" para quem paga ao receber. */
export function PixLater({ orderId, informed, label, className }: { orderId: string; informed?: boolean; label: string; className?: string }) {
  const told = usePixTold(orderId, informed);
  return <p className={className}>{told ? PIX_TOLD_LINE : `${label}: você paga pelo QR Code ao receber.`}</p>;
}

export function PixAdvance({ orderId, pixKey, proofUrl, informed = false }: { orderId?: string; pixKey: string; proofUrl?: string; informed?: boolean }) {
  const currentUser = useAuthStore((state) => state.currentUser);
  const [copied, setCopied] = useState(false), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), [told, setTold] = useState(informed), [telling, setTelling] = useState(false), [tellFailed, setTellFailed] = useState(false);
  const copying = useRef(false), receipt = useRef(""), timer = useRef<number | undefined>(undefined), identity = useRef(orderId), mounted = useRef(true);
  identity.current = orderId;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; window.clearTimeout(timer.current); }; }, []);
  useEffect(() => { window.clearTimeout(timer.current); setCopied(false); setFailed(false); setTellFailed(false); setTold(informed || wasTold(orderId)); }, [orderId, pixKey, informed]);

  /** Registro opcional para a loja: nunca segura o botão nem diz que o dinheiro entrou. */
  const record = async (paymentInformed: boolean) => {
    if (!orderId) return false;
    const controller = new AbortController(), timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const guestKey = readGuestOrders().find((order) => order.id === orderId)?.trackingKey;
      const token = guestKey ? null : await currentUser?.getIdToken();
      if (controller.signal.aborted || (!guestKey && !token)) return false;
      const response = await fetch("/api/customer/pix-key-copied", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ orderId, ...(guestKey ? { trackingKey: guestKey } : {}), ...(paymentInformed ? { informed: true } : {}) }), cache: "no-store", keepalive: true, signal: controller.signal });
      return response.ok;
    } catch { return false; } finally { window.clearTimeout(timeout); }
  };

  const copy = async () => {
    if (copying.current) return;
    copying.current = true; setBusy(true); setFailed(false);
    const current = () => mounted.current && identity.current === orderId;
    try {
      if (!(await copyConfirmedText(pixKey))) { if (current()) { setFailed(true); haptic("error"); } return; }
      if (current()) {
        setCopied(true); haptic("step");
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => { if (current()) setCopied(false); }, 6000);
      }
      if (orderId && receipt.current !== orderId) void record(false).then((ok) => { if (ok) receipt.current = orderId; });
    } catch { if (current()) { setFailed(true); haptic("error"); } }
    finally { copying.current = false; if (mounted.current) setBusy(false); }
  };

  /** Avisar a loja não tira o cliente do pedido: registra aqui e o comprovante vai por um link, quando ele quiser. */
  const tell = async () => {
    if (telling) return;
    haptic("step"); setTelling(true); setTellFailed(false);
    const ok = await record(true);
    if (ok && orderId) rememberTold(orderId);
    if (!mounted.current || identity.current !== orderId) return;
    setTelling(false);
    if (ok) setTold(true); else { setTellFailed(true); haptic("error"); }
  };

  return (
    <div className={styles.box}>
      <label className={styles.key}><span>Chave Pix</span><input readOnly value={pixKey} aria-label="Chave PIX" /></label>
      <DflContextAction icon={Copy} surface="light" disabled={busy} onClick={() => void copy()}>{copied ? "Chave copiada" : busy ? "Copiando…" : "Copiar chave Pix"}</DflContextAction>
      {copied && <p className={styles.note} role="status">Chave copiada. Cole no app do seu banco; copiar ainda não é pagar.</p>}
      {failed && <DflNotice tone="warning">Não foi possível copiar automaticamente. Selecione a chave acima e copie manualmente.</DflNotice>}
      {!told && <DflButton variant="secondary" surface="light" className={styles.done} disabled={telling} onClick={() => void tell()}><Check size={18} aria-hidden="true" /> {telling ? "Avisando…" : "Já fiz o Pix"}</DflButton>}
      {tellFailed && <DflNotice tone="warning">Não conseguimos avisar a loja agora. Tente de novo ou envie o comprovante.</DflNotice>}
      <p className={styles.note} role="status">{told ? "Avisamos a loja. O pagamento só conta depois que ela conferir." : "O pagamento só conta depois que a loja conferir."}</p>
      {proofUrl && (told || tellFailed) && <a className={styles.proof} href={proofUrl} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true" /> Enviar comprovante no WhatsApp</a>}
    </div>
  );
}

/** Quem escolheu antecipar vê a chave; quem paga na entrega abre com um toque, se quiser. Sem chave gravada, nada aparece. */
export function PixOffer({ anticipated, pixKey, children, ...props }: { anticipated: boolean; pixKey?: string; children?: ReactNode; orderId?: string; proofUrl?: string; informed?: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [props.orderId]);
  if (!pixKey) return null;
  if (!anticipated && !open && !props.informed) return <DflContextAction icon={QrCode} surface="light" onClick={() => { haptic("step"); setOpen(true); }}>Antecipar o Pix</DflContextAction>;
  return <>{children ?? <PixAdvance pixKey={pixKey} {...props} />}</>;
}
