"use client";

import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { useCustomerRewards } from "@/hooks/useCustomerRewards";
import { ordersUntilReward } from "@/lib/rewardProgress";
import styles from "./CartModal.module.css";

/** Fidelidade onde a decisão acontece: uma linha, só com campanha ativa, contagem confirmada e benefício perto. */
export function CartRewardLine() {
  const rewards = useCustomerRewards();
  const stats = useCustomerOrderStats();
  if (rewards.configLoading || rewards.configError || !rewards.config.active || !stats.initialized || stats.loading || stats.error) return null;
  const remaining = ordersUntilReward(stats.completed, rewards.config.everyOrders);
  if (remaining === null || remaining > 2) return null;
  return <p className={styles.reward}>{remaining === 1 ? "Quando este pedido for finalizado, você completa o próximo benefício." : `Faltam ${remaining} pedidos finalizados para o próximo benefício.`}</p>;
}
