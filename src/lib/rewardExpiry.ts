import type { CustomerReward } from "@/lib/rewards";

// Regra pura (sem Firestore) para que a home decida se o benefício expirou
// sem carregar "@/lib/rewards" na primeira carga.
export function rewardIsExpired(reward: CustomerReward, now = Date.now()) {
  return Boolean(reward.expiresAt && reward.expiresAt.toMillis() < now);
}
