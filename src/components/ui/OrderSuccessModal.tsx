"use client";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useRef, useState } from "react";
import { copyConfirmedText } from "@/lib/copyConfirmedText";
import { historicalOrderTotal } from "@/lib/orderCompat";
import {CommunicationNotice} from "@/components/health/CommunicationNotice";
import { CustomerPwaInvite } from "@/components/home/CustomerPwaInvite";
import { CustomerPushPreference } from "@/components/home/CustomerPushPreference";
import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { haptic } from "@/lib/haptics";
import { useAuthStore } from "@/store/auth.store";
import { readGuestOrders } from "@/lib/guestContinuity";
import styles from "./OrderSuccessModal.module.css";
import { useVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { campaignMessage } from "@/lib/campaignMessages";
import { DflNotice } from "@/components/ui/DflNotice";
import { Banknote, Bike, Check, Copy, CreditCard, Info, MessageCircle, QrCode, ShoppingBag } from "lucide-react";

type SuccessData = {
  orderId?: string;
  isScheduled?: boolean;
  /** Dia e horário combinados, já escritos como o cliente os escolheu. */
  scheduledLabel?: string;
  deliveryMode?: "delivery" | "pickup";
  total?: number;
  whatsappUrl?: string;
  paymentMethod?: "pix" | "cartao" | "dinheiro";
  pixMoment?: "antecipado" | "entrega";
  changeFor?: number;
  pixKey?: string;
  cartPreserved?: boolean;
  localReceiptUnavailable?: boolean;
  rescueMessage?: string;
};

const money = (value: number) =>
  value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

export function OrderSuccessModal() {
  const { modalData, closeModal, openModal } = useUIStore();
  const clearCart = useCartStore((state) => state.clearCart);

  const data = (modalData ?? {}) as SuccessData;

  const campaign=useVisualCampaign();
  const [copied, setCopied] = useState(false);
  const currentUser=useAuthStore(s=>s.currentUser);
  const [copyError,setCopyError]=useState(false);
  const [copyBusy,setCopyBusy]=useState(false);
  const copying=useRef(false),receipt=useRef<string|null>(null),telemetryPending=useRef(new Set<string>()),copyTimer=useRef<number|undefined>(undefined);
  const identity=useRef(data.orderId);identity.current=data.orderId;
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;window.clearTimeout(copyTimer.current);};},[]);
  useEffect(()=>{window.clearTimeout(copyTimer.current);setCopied(false);setCopyError(false);},[data.orderId,data.pixKey]);
  const total=historicalOrderTotal(data);
  const seasonal=campaignMessage(campaign,"confirmation",{nome:currentUser?.displayName,pedido:data.orderId?.slice(-8).toUpperCase()});
  const [cartCleared, setCartCleared] = useState(false);
  const [clearArmed, setClearArmed] = useState(false);
  // R20: o convite de PWA so aparece apos dois pedidos realmente registrados
  // neste aparelho, nunca durante checkout ou enquanto o sucesso esta aberto.
  useEffect(() => {
    if (!data.orderId) return;
    try {
      const key = "dfl:customer-pwa-count-v1";
      const lastKey = "dfl:customer-pwa-last-confirmed-v1";
      if (localStorage.getItem(lastKey) !== data.orderId) {
        const oldCount = Number(localStorage.getItem(key)) || 0;
        localStorage.setItem(key, String(Math.min(20, oldCount + 1)));
        localStorage.setItem(lastKey, data.orderId);
      }
      window.dispatchEvent(new Event("dfl:pwa-order-confirmed"));
    } catch { /* armazenamento opcional */ }
  }, [data.orderId]);

  const ref = data.orderId
    ? `#${data.orderId.slice(-8).toUpperCase()}`
    : "Pedido";

  const isPix =
    data.paymentMethod === "pix" &&
    Boolean(data.pixKey);

  const copyPix = async () => {
    if (!data.pixKey||copying.current) return;
    copying.current=true;setCopyBusy(true);setCopyError(false);
    const orderId=data.orderId;
    const current=()=>mounted.current&&identity.current===orderId;
    try {
      if(!await copyConfirmedText(data.pixKey)){if(current()){setCopyError(true);haptic("error");}return;}
      if(current()){
        setCopied(true);haptic("step");
        window.clearTimeout(copyTimer.current);
        copyTimer.current=window.setTimeout(()=>{if(current())setCopied(false)},1800);
      }
      if(orderId&&receipt.current!==orderId&&!telemetryPending.current.has(orderId)){
        telemetryPending.current.add(orderId);
        // Optional receipt must never hold the clipboard button hostage.
        void (async()=>{
          const controller=new AbortController();
          const timeout=window.setTimeout(()=>controller.abort(),8000);
          try{
            const guestKey=readGuestOrders().find(o=>o.id===orderId)?.trackingKey;
            const token=guestKey?null:await currentUser?.getIdToken();
            if(!controller.signal.aborted&&(guestKey||token)){
              const res=await fetch("/api/customer/pix-key-copied",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({orderId,...(guestKey?{trackingKey:guestKey}:{})}),cache:"no-store",keepalive:true,signal:controller.signal});
              if(res.ok)receipt.current=orderId;
            }
          }catch{/* Copy result is independent from optional telemetry. */}
          finally{window.clearTimeout(timeout);telemetryPending.current.delete(orderId);}
        })();
      }
    }catch{if(current()){setCopyError(true);haptic("error");}}
    finally{copying.current=false;if(mounted.current)setCopyBusy(false);}
  };

  const openWhatsAppSupport = () => {
    if (!data.whatsappUrl) return;
    haptic("step");
    // A noopener window may return null even when it opened. Navigate exactly once.
    window.location.assign(data.whatsappUrl);
  };

  const confirmClear = () => {
    if (!clearArmed) {
      setClearArmed(true);
      haptic("step");
      return;
    }
    clearCart();
    setCartCleared(true);
    setClearArmed(false);
    haptic("success");
  };

  const openOrders = () => {
    haptic("step");
    openModal("orders",data.orderId?{orderId:data.orderId,tab:"active"}:undefined);
  };

  return (
    <ModalBase
      title={
        data.isScheduled
          ? "Pedido agendado"
          : "Pedido recebido"
      }
      onClose={closeModal}
      tone="light"
    >
      <div className={styles.body}>
        <div className={styles.icon} aria-hidden="true"><Check size={30} strokeWidth={3}/></div>

        <h2>
          {data.isScheduled
            ? "Pedido agendado"
            : isPix
              ? "Pedido recebido. Falta o Pix!"
              : "Pedido recebido"}
        </h2>

        <p className={styles.lead}>
          {isPix
            ? "Só falta o pagamento. Você já pode acompanhar seu pedido em Meus pedidos."
            : "Agora é com a gente. Você acompanha cada etapa em Meus pedidos."}
        </p>
        {seasonal&&<p className={styles.season}>{seasonal}</p>}

        {data.orderId&&<CommunicationNotice context="success"/>}
        {/* Pranchas CX50/CX51: resumo em linhas; registrado não significa pago. */}
        <dl className={styles.receipt} aria-label="Resumo do pedido">
          <div>{data.deliveryMode==="pickup"?<ShoppingBag size={20} aria-hidden="true"/>:<Bike size={20} aria-hidden="true"/>}<dt>{data.deliveryMode === "pickup" ? "Retirada" : "Entrega"}{data.isScheduled ? " agendada" : ""}{data.isScheduled && data.scheduledLabel && <small data-scheduled-for>{data.scheduledLabel}</small>}<small>Pedido <b>{ref}</b></small></dt><dd/></div>
          {!isPix&&(data.paymentMethod==="cartao"||data.paymentMethod==="dinheiro")&&<div>
            {data.paymentMethod==="cartao"?<CreditCard size={20} aria-hidden="true"/>:<Banknote size={20} aria-hidden="true"/>}
            <dt>{data.paymentMethod==="cartao"?"Cartão":"Dinheiro"} {data.deliveryMode==="pickup"?"na retirada":"na entrega"}<small>Pagamento no recebimento</small></dt>
            <dd>{total!==null?money(total):""}</dd>
          </div>}
          {!isPix&&data.paymentMethod==="dinheiro"&&typeof data.changeFor==="number"&&total!==null&&data.changeFor>total&&<div><span/><dt>Troco para {money(data.changeFor)}</dt><dd>{money(data.changeFor-total)}</dd></div>}
          {!isPix&&data.paymentMethod==="pix"&&data.pixMoment==="entrega"&&<div>
            <QrCode size={20} aria-hidden="true"/>
            <dt>{data.deliveryMode==="pickup"?"Pix na retirada":"Pix na entrega"}<small>Pague pelo QR Code ao receber</small></dt>
            <dd>{total!==null?money(total):""}</dd>
          </div>}
          {!isPix&&!data.paymentMethod&&total!==null&&<div><span/><dt>Total</dt><dd>{money(total)}</dd></div>}
        </dl>

        {isPix && (
          <section className={styles.pixFlow} aria-label="Pagamento via Pix">
            <header><strong><QrCode size={18} aria-hidden="true"/> Pagamento via Pix</strong><span>Pendente</span></header>
            <div className={styles.pixAmount}><span>Valor a pagar</span><strong>{total!==null ? money(total) : "Valor do pedido"}</strong></div>
            <div className={styles.pixKey}>
              <label><span>Chave Pix</span><input readOnly value={data.pixKey} aria-label="Chave PIX"/></label>
            </div>
            <DflButton variant="primary" surface="light" className={styles.copyKey} disabled={copyBusy} onClick={() => void copyPix()}>
              <Copy size={18} aria-hidden="true"/> {copied?"Chave copiada":copyBusy?"Copiando…":"Copiar chave Pix"}
            </DflButton>
            {copyError&&<DflNotice tone="warning">Não foi possível copiar automaticamente. Selecione a chave acima e copie manualmente.</DflNotice>}
            {data.whatsappUrl && <button className={styles.proof} type="button" onClick={openWhatsAppSupport}><MessageCircle size={18} aria-hidden="true"/> Enviar comprovante pelo WhatsApp</button>}
            <p className={styles.pixNote}><Info size={16} aria-hidden="true"/> O pagamento ainda não é confirmado automaticamente; a equipe confirma depois do Pix.</p>
          </section>
        )}

        <DflButton variant={isPix?"secondary":"primary"} surface="light"
          className={styles.primary}
          type="button"
          onClick={openOrders}
        >
          Acompanhar meu pedido
        </DflButton>

        {currentUser&&data.orderId&&(data.deliveryMode==="pickup"||(data.deliveryMode==="delivery"&&process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true"))&&<CustomerPushPreference deliveryMode={data.deliveryMode} key={currentUser.uid+":"+data.orderId} user={currentUser} orderId={data.orderId} tone="light"/>}

        {data.whatsappUrl && !isPix && (
          <button
            className={styles.support}
            data-brand="whatsapp"
            type="button"
            onClick={openWhatsAppSupport}
          >
            <span>Precisa falar com a gente?</span>
            <strong>Chamar no WhatsApp</strong>
          </button>
        )}

        {data.localReceiptUnavailable&&<div className={styles.cartDecision} role="status"><strong>Guarde a referência {ref}</strong><p>O pedido foi registrado, mas o comprovante não pôde ser salvo neste aparelho. Sua tentativa foi mantida. Confira antes de fazer outro pedido.</p></div>}
        {data.cartPreserved &&
          !cartCleared && (
            <section className={styles.cartDecision}>
              <div>
                <strong>
                  Seu pedido já está seguro.
                </strong>
                <p>
                  Se terminou por aqui, você pode
                  limpar os itens. Isso não altera
                  o pedido que acabou de fazer.
                </p>
              </div>

              <div className={styles.cartActions}>
                <DflButton variant="danger" surface="light"
                  type="button"
                  className={styles.clearConfirmed}
                  onClick={confirmClear}
                >
                  {clearArmed ? "Confirmar limpeza" : "Limpar sacola"}
                </DflButton>

                <DflButton variant="secondary" surface="light"
                  type="button"
                  className={styles.keepCart}
                  onClick={() => { setClearArmed(false); closeModal(); }}
                >
                  Manter itens
                </DflButton>
              </div>
            </section>
          )}

        {cartCleared && (
          <div
            className={styles.clearedNotice}
            role="status"
          >
            Carrinho limpo. Seu pedido continua
            salvo normalmente.
          </div>
        )}

        <button type="button" className={styles.link} onClick={closeModal}>Voltar ao cardápio</button>

        {data.orderId&&<CustomerPwaInvite orderConfirmed hold={isPix}/>}
        <small className={styles.deliveryNote}>
          Confira o andamento em Meus pedidos. Os avisos dependem das suas escolhas e da disponibilidade de cada canal.
        </small>
      </div>
    </ModalBase>
  );
}
