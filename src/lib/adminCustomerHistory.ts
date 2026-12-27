/** Ficha completa sob pedido: lê os pedidos deste cliente (conta e telefone), além dos que o painel já carregou. */
import { collection, getDocs, limit, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { AdminOrder } from "@/lib/adminOrders";

export const CUSTOMER_HISTORY_LIMIT = 200;

export async function loadCustomerOrders(order: AdminOrder): Promise<{ orders: AdminOrder[]; complete: boolean }> {
  const filters: Array<[string, string]> = [];
  const id = String(order.userId ?? "").trim(), phone = String(order.userPhone ?? "").trim();
  if (id) filters.push(["userId", id]);
  if (phone.replace(/\D/g, "").length >= 10) filters.push(["userPhone", phone]);
  const snapshots = await Promise.all(filters.map(([field, value]) => getDocs(query(collection(db, "Pedidos"), where(field, "==", value), limit(CUSTOMER_HISTORY_LIMIT)))));
  const byId = new Map<string, AdminOrder>();
  for (const snapshot of snapshots) for (const item of snapshot.docs) byId.set(item.id, { id: item.id, ...item.data() } as AdminOrder);
  return { orders: [...byId.values()], complete: snapshots.every((snapshot) => snapshot.size < CUSTOMER_HISTORY_LIMIT) };
}
