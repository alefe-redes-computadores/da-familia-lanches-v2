"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DflButton } from "@/components/ui/DflButton";
import { ModalBase } from "@/components/ui/ModalBase";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import {planOrderRepeat,repeatPlanDescription,cartSignature} from "@/lib/orderRepeatPlan";
import { getOrderItems, formatHistoricalOrderTotal } from "@/lib/orderCompat";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { useLastCustomerOrder } from "@/hooks/useLastCustomerOrder";
import { useCatalog } from "@/hooks/useCatalog";
import { haptic } from "@/lib/haptics";
import { CatalogImage } from "@/components/ui/CatalogImage";
import styles from "./LastOrderCard.module.css";
import { DflNotice } from "@/components/ui/DflNotice";
import { BrandMark } from "@/components/ui/BrandMark";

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
    activeStale,
  } = useCustomerOrders(user);
  const { lastOrder: order, loading: lastOrderLoading, error: lastOrderError } = useLastCustomerOrder(
    user,
    !activeLoading && activeOrders.length === 0 && !activeStale,
  );

  const { products, addons, source, loading:catalogLoading, error:catalogError, reload:reloadCatalog } = useCatalog({ sellable: true });
  const catalogReady=!catalogLoading&&!catalogError&&source==="hybrid";
  const catalogRef=useRef({products,addons,catalogReady});catalogRef.current={products,addons,catalogReady};
  const orderRef=useRef(order?.id);orderRef.current=order?.id;
  const repeatAllowed=Boolean(order)&&!activeLoading&&!activeStale&&activeOrders.length===0;
  const repeatAllowedRef=useRef(repeatAllowed);repeatAllowedRef.current=repeatAllowed;
  useEffect(()=>{setRepeatConfirmation(null);setRepeatError("");},[order?.id,repeatAllowed]);

  const data = useMemo(() => {
    if (!order) return null;

    const compatibleItems = getOrderItems(order);
    const byId=new Map(products.map(product=>[product.id,product]));
    const items = compatibleItems
      .map((item) => {
        // Historical thumbnail identity must never be inferred from a reused name.
        const product = item.id ? byId.get(item.id) : undefined;
        return {
          name: item.name,
          image: String(product?.image ?? ""),
          weight: Number(item.price || 0) * Math.max(1, Number(item.quantity || 1)),
        };
      })
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3);

    const total = formatHistoricalOrderTotal(order);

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
    activeStale ||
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
    if(!catalogReady){setRepeatError("Atualize o cardápio antes de repetir o pedido.");void reloadCatalog();return;}
    const plan=planOrderRepeat(order,products,addons);
    if(!plan.items.length){haptic("error");setRepeatError("Esse pedido usa itens que não estão disponíveis agora. Abra os detalhes para escolher novamente.");return;}
    const initialCart=cartSignature(useCartStore.getState().items);
    // V84 R1: explicit preview when content changed or replacing an existing cart.
    const proceed=()=>{
      if(useAuthStore.getState().currentUser?.uid!==user.uid||orderRef.current!==order.id||!repeatAllowedRef.current)return;
      if(!catalogRef.current.catalogReady){setRepeatError("O cardápio precisa de atualização. Sua sacola foi preservada.");setRepeatConfirmation(null);return;}
      const latest=planOrderRepeat(order,catalogRef.current.products,catalogRef.current.addons);
      if(latest.signature!==plan.signature||cartSignature(useCartStore.getState().items)!==initialCart){setRepeatError("O cardápio ou a sacola mudou. Toque em Pedir novamente para revisar.");setRepeatConfirmation(null);return;}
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
          <span><BrandMark className={styles.fallbackMark} /></span>
        )}
      </div>

      <div className={styles.body}>
        <span className={styles.eyebrow}>
          Bateu vontade de novo?
        </span>

        <strong className={styles.title}>
          {data.items
            .map((item) => item.name)
            .filter(Boolean)
            .join(" · ") || "Seu último pedido"}
        </strong>

        <p>
          {data.total}
          {data.address
            ? ` · ${data.address}`
            : ""}
        </p>
        {lastOrderError&&<small className={styles.meta} role="status">Último pedido disponível. Histórico em atualização.</small>}
        {repeatError && <DflNotice tone="error">{repeatError}</DflNotice>}
      </div>

      <div className={styles.actions}>
        <DflButton variant="primary" surface="light" className={styles.primary} onClick={repeatLastOrder} disabled={catalogLoading}>
          {catalogReady?"Pedir novamente":catalogLoading?"Atualizando cardápio…":"Atualizar cardápio"}
        </DflButton>

        <DflButton variant="secondary" surface="light" className={styles.secondary} onClick={() => openModal("orders", { orderId: order.id, tab: "history" })}>
          Ver detalhes
        </DflButton>
      </div>
      {repeatConfirmation && (
        <ModalBase title="Repetir pedido anterior?" initialFocus="[data-repeat-cancel]" onClose={()=>setRepeatConfirmation(null)}>
          <div className={styles.repeatContent}>
            <p>{repeatConfirmation.message}</p>
            <div className={styles.repeatActions}>
              <DflButton variant="secondary" surface="light" data-repeat-cancel="true" onClick={()=>{setRepeatConfirmation(null);setRepeatError("Sua sacola foi preservada.");}}>Manter minha sacola</DflButton>
              <DflButton variant="primary" surface="light" onClick={repeatConfirmation.proceed}>Sim, revisar pedido</DflButton>
            </div>
          </div>
        </ModalBase>
      )}
    </section>
  );
}
