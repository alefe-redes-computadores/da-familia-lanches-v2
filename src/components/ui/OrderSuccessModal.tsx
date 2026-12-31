"use client";
import { DflButton } from "@/components/ui/DflButton";
import { PIX_TOLD_LINE, PixAdvance, PixOffer, usePixTold } from "@/components/ui/PixAdvance";

import { useEffect, useRef, useState } from "react";
import { historicalOrderTotal } from "@/lib/orderCompat";
import {CommunicationNotice} from "@/components/health/CommunicationNotice";
import { CustomerPwaInvite } from "@/components/home/CustomerPwaInvite";
import { CustomerPushPreference } from "@/components/home/CustomerPushPreference";
import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { haptic } from "@/lib/haptics";
import { useAuthStore } from "@/store/auth.store";
import styles from "./OrderSuccessModal.module.css";
import { useVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { campaignMessage } from "@/lib/campaignMessages";
import { DflNotice } from "@/components/ui/DflNotice";
import { Banknote, Bike, Check, CreditCard, QrCode, ShoppingBag } from "lucide-react";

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
  campaignOrigin?: string | null;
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
  const currentUser=useAuthStore(s=>s.currentUser);
  const total=historicalOrderTotal(data);
  const seasonal=campaignMessage(campaign,"confirmation",{nome:currentUser?.displayName,pedido:data.orderId?.slice(-8).toUpperCase()});
  const pixTold = usePixTold(data.orderId);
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

  // "Falta o Pix" só quando o cliente escolheu antecipar. Na entrega, antecipar é um toque opcional.
  const isPix = data.paymentMethod === "pix" && Boolean(data.pixKey) && data.pixMoment === "antecipado";
  const onDelivery = data.paymentMethod === "pix" && !isPix;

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
              ? pixTold ? "Pedido recebido. Pix em conferência" : "Pedido recebido. Falta o Pix!"
              : "Pedido recebido"}
        </h2>

        <p className={styles.lead}>
          {isPix
            ? pixTold ? "A loja vai conferir o pagamento. Você acompanha em Meus pedidos." : "Só falta o pagamento. Você já pode acompanhar seu pedido em Meus pedidos."
            : "Agora é com a gente. Você acompanha cada etapa em Meus pedidos."}
        </p>
        {seasonal&&<p className={styles.season}>{seasonal}</p>}

        {data.orderId&&<CommunicationNotice context="success"/>}
        {/* Pranchas CX50/CX51: resumo em linhas; registrado não significa pago. */}
        <dl className={styles.receipt} aria-label="Resumo do pedido">
          <div>{data.deliveryMode==="pickup"?<ShoppingBag size={20} aria-hidden="true"/>:<Bike size={20} aria-hidden="true"/>}<dt>{data.deliveryMode === "pickup" ? "Retirada" : "Entrega"}{data.isScheduled ? " agendada" : ""}{data.isScheduled && data.scheduledLabel && <small data-scheduled-for>{data.scheduledLabel}</small>}<small>Pedido <b>{ref}</b>{data.campaignOrigin ? ` · Campanha /p/${data.campaignOrigin}` : ""}</small></dt><dd/></div>
          {!isPix&&(data.paymentMethod==="cartao"||data.paymentMethod==="dinheiro")&&<div>
            {data.paymentMethod==="cartao"?<CreditCard size={20} aria-hidden="true"/>:<Banknote size={20} aria-hidden="true"/>}
            <dt>{data.paymentMethod==="cartao"?"Cartão":"Dinheiro"} {data.deliveryMode==="pickup"?"na retirada":"na entrega"}<small>Pagamento no recebimento</small></dt>
            <dd>{total!==null?money(total):""}</dd>
          </div>}
          {!isPix&&data.paymentMethod==="dinheiro"&&typeof data.changeFor==="number"&&total!==null&&data.changeFor>total&&<div><span/><dt>Seu troco (para {money(data.changeFor)})</dt><dd>{money(data.changeFor-total)}</dd></div>}
          {onDelivery&&<div>
            <QrCode size={20} aria-hidden="true"/>
            <dt>{data.deliveryMode==="pickup"?"Pix na retirada":"Pix na entrega"}<small>{pixTold?PIX_TOLD_LINE:"Pague pelo QR Code ao receber"}</small></dt>
            <dd>{total!==null?money(total):""}</dd>
          </div>}
          {!isPix&&!data.paymentMethod&&total!==null&&<div><span/><dt>Total</dt><dd>{money(total)}</dd></div>}
        </dl>

        {(isPix||onDelivery)&&<PixOffer anticipated={isPix} orderId={data.orderId} pixKey={data.pixKey}>
          <section className={styles.pixFlow} aria-label="Pagamento via Pix">
            <header><strong><QrCode size={18} aria-hidden="true"/> {isPix?"Pix antecipado":"Antecipar o Pix"}</strong><span>Não confirmado</span></header>
            <div className={styles.pixAmount}><span>Valor a pagar</span><strong>{total!==null ? money(total) : "Valor do pedido"}</strong></div>
            <PixAdvance orderId={data.orderId} pixKey={data.pixKey??""} proofUrl={data.whatsappUrl}/>
          </section>
        </PixOffer>}

        <DflButton variant="primary" surface="light"
          className={styles.primary}
          type="button"
          onClick={openOrders}
        >
          Acompanhar meu pedido
        </DflButton>

        {currentUser&&data.orderId&&(data.deliveryMode==="pickup"||(data.deliveryMode==="delivery"&&process.env.NEXT_PUBLIC_DFL_CUSTOMER_DELIVERY_PUSH_ENABLED==="true"))&&<CustomerPushPreference deliveryMode={data.deliveryMode} key={currentUser.uid+":"+data.orderId} user={currentUser} orderId={data.orderId} tone="light"/>}

        {data.whatsappUrl && !isPix && (
          <a
            className={styles.support}
            data-brand="whatsapp"
            href={data.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => haptic("step")}
          >
            <span>Precisa falar com a gente?</span>
            <strong>Chamar no WhatsApp</strong>
          </a>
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
