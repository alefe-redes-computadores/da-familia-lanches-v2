import { forgetOwnerDrafts } from "@/lib/productDraft";
import { parkCart, takeParkedCart } from "@/lib/cartOwnership";
import { useCartStore, type CartItem } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";

/** Depois de sair da conta: rascunhos apagados e sacola guardada só para esta conta. */
export function cleanAfterSignOut(owner: string): void {
  forgetOwnerDrafts(owner);
  if (parkCart(owner, useCartStore.getState().items)) useCartStore.getState().clearCart();
}

if (typeof window !== "undefined") {
  let current: string | null = null;
  useAuthStore.subscribe((state) => {
    if (state.loading) return;
    const uid = state.currentUser?.uid ?? null;
    if (uid === current) return;
    current = uid;
    if (!uid || useCartStore.getState().items.length) return;
    const parked = takeParkedCart<CartItem>(uid);
    if (parked.length) useCartStore.getState().replaceItems(parked);
  });
}
