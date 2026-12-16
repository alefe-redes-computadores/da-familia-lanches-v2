"use client";

import { useMemo, useRef, useState } from "react";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import {planOrderRepeat,repeatPlanDescription,cartSignature} from "@/lib/orderRepeatPlan";
import { getOrderItems, normalizeText } from "@/lib/orderCompat";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { useLastCustomerOrder } from "@/hooks/useLastCustomerOrder";
import { useCatalog } from "@/hooks/useCatalog";
import { haptic } from "@/lib/haptics";
import { CatalogImage } from "@/components/ui/CatalogImage";
import styles from "./LastOrderCard.module.css";

const money = (value: number) =>
  Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

const normalize = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function LastOrderCard(){const user=useAuthStore(s=>s.currentUser);return <LastOrderScoped key={user?.uid??"guest"}/>}
function LastOrderScoped() {
  const user = useAuthStore((state) => state.currentUser);
  const openModal = useUIStore((state) => state.openModal);
  const { replaceItems } = useCartStore();
  const cartItems = useCartStore((state) => state.items);
  const [repeatError, setRepeatError] = useState("");
  const [repeatConfirmation, setRepeatConfirmation] = useState<{ message: string; proceed: () => void } | null>(null); // DFL-R56-REPEAT-DIALOG

  const {
    activeOrders,
    loading: activeLoading,
  } = useCustomerOrders(user);
  const { lastOrder: order, loading: lastOrderLoading } = useLastCustomerOrder(
    user,
    !activeLoading && activeOrders.length === 0,
  );

  const { products, addons } = useCatalog();
  const catalogRef=useRef({products,addons});catalogRef.current={products,addons};

  const data = useMemo(() => {
    if (!order) return null;

    const compatibleItems = getOrderItems(order);
    const items = compatibleItems
      .map((item) => {
        const product =
          products.find((candidate) => candidate.id === item.id) ??
          products.find((candidate) => normalizeText(candidate.name) === normalizeText(item.name));
        return {
          name: item.name,
          image: String(product?.image ?? ""),
          weight: Number(item.price || 0) * Math.max(1, Number(item.quantity || 1)),
        };
      })
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);

    const total = Number(
      order.total ??
      order.valorTotal ??
      order.totalPrice ??
      0
    );

    const pickup = order.tipoEntrega === "pickup";

    const deliverySnapshot =
      order.deliverySnapshot &&
      typeof order.deliverySnapshot === "object"
        ? order.deliverySnapshot
        : null;

    const snapshotAddress = deliverySnapshot
      ? [
          deliverySnapshot.street,
          deliverySnapshot.number,
          deliverySnapshot.district,
        ].filter(Boolean).join(", ")
      : "";

    const rawAddress =
      pickup
        ? ""
        : snapshotAddress ||
          order.endereco ||
          order.address ||
          "";

    const address =
      typeof rawAddress === "string"
        ? rawAddress
        : String(
            rawAddress?.street ??
            rawAddress?.rua ??
            rawAddress?.address ??
            ""
          );

    const safeAddress =
      /retirada|balc[aã]o|local/i.test(address)
        ? ""
        : address;

    return {
      items,
      total,
      address: safeAddress,
    };
  }, [order, products]);

  /*
   * REGRA:
   * - pedido ativo = ActiveOrderBanner ocupa o slot;
   * - portanto este card some;
   * - sem ativo = último pedido finalizado aparece.
   */
  if (
    !user ||
    activeLoading ||
    lastOrderLoading ||
    activeOrders.length > 0 ||
    !order ||
    !data
  ) {
    return null;
  }

  const images = data.items.filter((item) => item.image).slice(0, 3);

  const repeatLastOrder = () => {
    setRepeatError("");
    const plan=planOrderRepeat(order,products,addons);
    if(!plan.items.length){haptic("error");setRepeatError("Esse pedido usa itens que não estão disponíveis agora. Abra os detalhes para escolher novamente.");return;}
    const initialCart=cartSignature(useCartStore.getState().items);
    // V84 R1: explicit preview when content changed or replacing an existing cart.
    const proceed=()=>{
      if(useAuthStore.getState().currentUser?.uid!==user.uid)return;
      const latest=planOrderRepeat(order,catalogRef.current.products,catalogRef.current.addons);
      if(latest.signature!==plan.signature||cartSignature(useCartStore.getState().items)!==initialCart){setRepeatError("O cardápio ou o carrinho mudou. Toque em Pedir novamente para revisar.");setRepeatConfirmation(null);return;}
      replaceItems(latest.items);setRepeatConfirmation(null);haptic("restore");openModal("cart");
    };
    if(plan.omitted.length||plan.changed.length||cartItems.length > 0){setRepeatConfirmation({message:repeatPlanDescription(plan,cartItems.length),proceed});return;}
    proceed();
  };

  return (
    <section
      className={styles.card}
      aria-label="Pedir novamente"
    >
      <div
        className={styles.visuals}
        aria-hidden="true"
      >
        {images.map((item, index) => (
          <CatalogImage
            key={`${item.name}-${index}`}
            src={item.image}
            alt=""
            sizes="64px"
            quality={62}
          />
        ))}

        {!images.length && (
          <span>DFL</span>
        )}
      </div>

      <div className={styles.body}>
        <span className={styles.eyebrow}>
          BATEU VONTADE DE NOVO?
        </span>

        <strong className={styles.title}>
          {data.items
            .map((item) => item.name)
            .filter(Boolean)
            .join(" · ") || "Seu último pedido"}
        </strong>

        <p>
          {money(data.total)}
          {data.address
            ? ` · ${data.address}`
            : ""}
        </p>
        {repeatError && <small className={styles.error}>{repeatError}</small>}
      </div>

      <div className={styles.actions}>
        <button
          className={styles.primary}
          type="button"
          onClick={repeatLastOrder}
        >
          Pedir novamente
        </button>

        <button
          className={styles.secondary}
          type="button"
          onClick={() => openModal("orders", { orderId: order.id, tab: "history" })}
        >
          Ver detalhes
        </button>
      </div>
      {repeatConfirmation && (
        <div className={styles.repeatBackdrop} onClick={() => setRepeatConfirmation(null)}>
          <div className={styles.repeatDialog} role="dialog" aria-modal="true" aria-labelledby="dfl-repeat-title" aria-describedby="dfl-repeat-description" onClick={event => event.stopPropagation()}>
            <span className={styles.repeatEyebrow}>CONFIRMAÇÃO DO PEDIDO</span>
            <h2 id="dfl-repeat-title">Repetir pedido anterior?</h2>
            <p id="dfl-repeat-description">{repeatConfirmation.message}</p>
            <div className={styles.repeatActions}>
              <button type="button" className={styles.repeatCancel} onClick={() => {setRepeatConfirmation(null);setRepeatError("Seu carrinho foi preservado.");}}>Manter meu carrinho</button>
              <button type="button" className={styles.repeatApprove} onClick={repeatConfirmation.proceed}>Sim, revisar pedido</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
