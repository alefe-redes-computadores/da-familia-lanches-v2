"use client";
import { useShopStatus } from "@/hooks/useShopStatus";
import styles from "./ShopStatusNotice.module.css";

/** VIS-CX16 — estado da loja visivel fora da home (pagina de produto), com o mesmo texto da home. */
export function ShopStatusNotice() {
  const shopStatus = useShopStatus();
  if (shopStatus.confirmed === false || shopStatus.isOpen) return null;
  if (!(shopStatus.mode === "test_open" || shopStatus.mode === "force_closed" || shopStatus.source === "exception")) return null;
  const maintenance = shopStatus.mode === "test_open";
  return (
    <div className={styles.notice} role="status" data-maintenance={maintenance}>
      <strong>{maintenance ? "Estamos em manutenção" : shopStatus.message || "A loja está fechada agora."}</strong>
      <span>{maintenance ? "Você pode explorar o cardápio, mas os pedidos e agendamentos estão temporariamente indisponíveis." : "Você ainda pode explorar o cardápio e montar seu pedido para agendamento."}</span>
    </div>
  );
}
