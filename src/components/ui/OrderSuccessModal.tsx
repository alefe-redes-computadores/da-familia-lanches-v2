"use client";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useState } from "react";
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

type SuccessData = {
  orderId?: string;
  isScheduled?: boolean;
  deliveryMode?: "delivery" | "pickup";
  total?: number;
  whatsappUrl?: string;
  paymentMethod?: "pix" | "cartao" | "dinheiro";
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

  const [copied, setCopied] = useState(false);
  const currentUser=useAuthStore(s=>s.currentUser);
  const [copyRecorded,setCopyRecorded]=useState(false);
  useEffect(()=>setCopyRecorded(false),[data.orderId]);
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
    if (!data.pixKey) return;

    try { await navigator.clipboard.writeText(data.pixKey); } catch { return; }
    setCopied(true);
    haptic("step");
    if(data.orderId&&!copyRecorded){
      try {
        const guestKey=readGuestOrders().find(o=>o.id===data.orderId)?.trackingKey;
        const token=guestKey?null:await currentUser?.getIdToken();
        if(guestKey||token){const res=await fetch("/api/customer/pix-key-copied",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({orderId:data.orderId,...(guestKey?{trackingKey:guestKey}:{})}),cache:"no-store",keepalive:true});if(res.ok)setCopyRecorded(true);}
      }catch{/* Copiar a chave continua funcionando sem telemetria. */}
    }

    window.setTimeout(
      () => setCopied(false),
      1800,
    );
  };

  const openWhatsAppSupport = () => {
    if (!data.whatsappUrl) return;

    haptic("step");

    const opened = window.open(
      data.whatsappUrl,
      "_blank",
      "noopener,noreferrer",
    );

    if (!opened) {
      window.location.href = data.whatsappUrl;
    }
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
    openModal("orders");
  };

  return (
    <ModalBase
      title={
        data.isScheduled
          ? "Pedido agendado"
          : "Pedido recebido"
      }
      onClose={closeModal}
    >
      <div className={styles.body}>
        <div
          className={styles.icon}
          aria-hidden="true"
        >
          ✓
        </div>

        <span className={styles.eyebrow}>
          {data.isScheduled
            ? "TUDO CERTO · PEDIDO AGENDADO"
            : "TUDO CERTO · PEDIDO RECEBIDO"}
        </span>

        <h2>
          {isPix
            ? "Seu pedido foi recebido."
            : "Agora é com a gente."}
        </h2>

        <p>
          {isPix
            ? "Finalize o PIX abaixo. Você pode acompanhar o andamento em Meus pedidos."
            : "Seu pedido já está salvo. Você pode acompanhar cada etapa em Meus pedidos."}
        </p>

        {data.orderId&&<CommunicationNotice context="success"/>}
        <div
          className={styles.receipt}
          aria-label="Resumo do pedido"
        >
          <div>
            <span>Referência</span>
            <strong>{ref}</strong>
          </div>

          {typeof data.total === "number" && (
            <div>
              <span>Total</span>
              <strong>{money(data.total)}</strong>
            </div>
          )}

          <div>
            <span>Recebimento</span>
            <strong>
              {data.deliveryMode === "pickup"
                ? "Retirada"
                : "Entrega"}
            </strong>
          </div>
        </div>

        {isPix && (
          <section className={styles.pixFlow}>
            <span>ETAPA FINAL · PAGAMENTO</span>

            <strong>
              Faça o PIX de{" "}
              {typeof data.total === "number"
                ? money(data.total)
                : "valor do pedido"}
            </strong>

            <p>
              Copie a chave abaixo no aplicativo do banco.
              Depois, se necessário, envie o comprovante
              pelo WhatsApp.
            </p>

            <div>
              <input
                readOnly
                value={data.pixKey}
                aria-label="Chave PIX"
              />

              <button
                type="button"
                onClick={() => void copyPix()}
              >
                {copied
                  ? "Copiado"
                  : "Copiar chave"}
              </button>
            </div>

            {data.whatsappUrl && (
              <DflButton variant="secondary" surface="light"
                className={styles.proof}
                type="button"
                onClick={openWhatsAppSupport}
              >
                Enviar comprovante pelo WhatsApp
              </DflButton>
            )}

            <small>
              O pagamento ainda não é confirmado
              automaticamente.
            </small>
          </section>
        )}

        <DflButton variant="primary" surface="light"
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
                <span>CARRINHO</span>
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
                  {clearArmed ? "Confirmar limpeza" : "Limpar carrinho"}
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

        <button
          className={styles.link}
          type="button"
          onClick={closeModal}
        >
          Voltar ao cardápio
        </button>

        {data.orderId&&<CustomerPwaInvite orderConfirmed/>}
        <small className={styles.deliveryNote}>
          Confira o andamento em Meus pedidos. Os avisos dependem das suas escolhas e da disponibilidade de cada canal.
        </small>
      </div>
    </ModalBase>
  );
}
