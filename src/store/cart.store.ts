import { roundMoney } from "@/lib/money";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { Product } from "@/data/products";
import { Addon } from "@/data/addons";

// Agora o item do carrinho guarda os Adicionais e Observações
export interface CartItem extends Product {
  cartId: string; // ID único para diferenciar (Ex: X-Bacon com ovo vs X-Bacon normal)
  quantity: number;
  selectedAddons: Addon[];
  observation: string;
  upsellSourceId?: string;
  unitRemovals?: Array<{ unit: number; removed: string[] }>;
  unitAdditions?: Array<{ unit: number; added: string[] }>;
}

// Aparelho sem espaço ou com armazenamento bloqueado: a sacola segue valendo na página aberta, sem quebrar o clique.
let saveFailed = false;
export const cartSaveFailed = () => saveFailed;
const deviceStorage: StateStorage = {
  getItem: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  setItem: (key, value) => { try { localStorage.setItem(key, value); saveFailed = false; } catch { saveFailed = true; } },
  removeItem: (key) => { try { localStorage.removeItem(key); } catch { saveFailed = true; } },
};

/** O que volta do aparelho não é confiável: só entra item inteiro; o resto é descartado, sem inventar preço nem quantidade. */
export function readStoredCartItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CartItem => Boolean(item) && typeof item.id === "string" && typeof item.cartId === "string"
    && typeof item.name === "string" && Number.isFinite(item.price) && item.price >= 0 && Number.isFinite(item.quantity) && item.quantity > 0)
    .map((item) => ({ ...item, selectedAddons: Array.isArray(item.selectedAddons) ? item.selectedAddons : [], observation: typeof item.observation === "string" ? item.observation : "" }));
}

type CartCommercial = { upsellSourceId?: string; unitPrice?: number; unitRemovals?: Array<{ unit: number; removed: string[] }>; unitAdditions?: Array<{ unit: number; added: string[] }> };

interface CartState {
  items: CartItem[];
  
  // A função addItem agora recebe opcionais (adicionais e obs)
  addItem: (product: Product, quantity?: number, addons?: Addon[], obs?: string, commercial?: CartCommercial) => void;
  addItemExact: (product: Product, quantity: number, addons: Addon[], obs: string, commercial?: CartCommercial) => boolean;
  editItem: (cartId: string, product: Product, quantity: number, addons: Addon[], obs: string, commercial?: CartCommercial) => boolean;
  
  removeItem: (cartId: string) => void; // Remove pelo ID único
  restoreItem: (item: CartItem) => void;
  increaseQtd: (cartId: string) => void;
  decreaseQtd: (cartId: string) => void;
  clearCart: () => void;
  replaceItems: (items: CartItem[]) => void;
  getCartTotal: () => number;
}

const clampCartQuantity = (value: number) => Math.min(30, Math.max(1, Math.trunc(Number(value) || 1)));

function makeCartLine(product: Product, quantity: number, addons: Addon[], obs: string, commercial: CartCommercial): CartItem {
  const addonsTotal = addons.reduce((acc, ad) => acc + ad.price, 0);
  const commercialPrice = commercial.upsellSourceId && Number.isFinite(commercial.unitPrice) && Number(commercial.unitPrice) >= 0 ? Number(commercial.unitPrice) : Number(product.price);
  const addonsId = addons.map(a => a.id).sort().join("-");
  const commercialKey = commercial.upsellSourceId ? `upsell:${commercial.upsellSourceId}` : "regular";
  const cartId = `${product.id}|${addonsId}|${obs.trim()}|${commercialKey}`;
  return {
    ...product, cartId, quantity: clampCartQuantity(quantity), price: commercialPrice + addonsTotal,
    selectedAddons: addons, observation: obs,
    ...(commercial.upsellSourceId ? { upsellSourceId: commercial.upsellSourceId } : {}),
    ...(commercial.unitRemovals?.length ? { unitRemovals: commercial.unitRemovals } : {}),
    ...(commercial.unitAdditions?.length ? { unitAdditions: commercial.unitAdditions } : {}),
  };
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product, quantity = 1, addons = [], obs = "", commercial = {}) => {
        set((state) => {
          const line = makeCartLine(product, quantity, addons, obs, commercial);
          const existingItem = state.items.find((i) => i.cartId === line.cartId);
          return { items: existingItem
            ? state.items.map((i) => i.cartId === line.cartId ? { ...i, quantity: clampCartQuantity(i.quantity + quantity) } : i)
            : [...state.items, line] };
        });
      },

      addItemExact: (product, quantity, addons, obs, commercial = {}) => {
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 30) return false;
        const line = makeCartLine(product, quantity, addons, obs, commercial);
        const current = get().items;
        const existing = current.find((item) => item.cartId === line.cartId);
        if (existing && (existing.quantity + quantity > 30 || existing.price !== line.price)) return false;
        set({ items: existing ? current.map((item) => item.cartId === line.cartId ? { ...item, quantity: item.quantity + quantity } : item) : [...current, line] });
        return true;
      },

      editItem: (cartId, product, quantity, addons, obs, commercial = {}) => {
        // Uma única mutação persistida: caso a origem tenha sumido ou o destino não
        // comporte toda a quantidade, mantém a sacola exatamente como estava.
        const current = get().items;
        const edited = current.find((item) => item.cartId === cartId);
        if (!edited || edited.id !== product.id || !Number.isInteger(quantity) || quantity < 1 || quantity > 30) return false;
        const line = makeCartLine(product, quantity, addons, obs, commercial);
        const collision = current.find((item) => item.cartId !== cartId && item.cartId === line.cartId);
        if (collision && (collision.quantity + quantity > 30 || collision.price !== line.price)) return false;
        set({ items: current.flatMap((item) => item.cartId === cartId
          ? (collision ? [] : [line])
          : collision && item.cartId === collision.cartId ? [{ ...item, quantity: item.quantity + quantity }] : [item]) });
        return true;
      },

      removeItem: (cartId) =>
        set((state) => ({
          items: state.items.filter((i) => i.cartId !== cartId),
        })),

      restoreItem: (item) =>
        set((state) => ({
          items: !item.cartId || !Number.isFinite(item.quantity) || item.quantity <= 0 ||
            state.items.some((current) => current.cartId === item.cartId)
            ? state.items : [...state.items, { ...item, quantity: clampCartQuantity(item.quantity) }],
        })),

      increaseQtd: (cartId) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.cartId === cartId ? { ...i, quantity: clampCartQuantity(i.quantity + 1) } : i
          ),
        })),

      decreaseQtd: (cartId) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              i.cartId === cartId ? { ...i, quantity: i.quantity - 1 } : i
            )
            .filter((i) => i.quantity > 0),
        })),

      clearCart: () => set({ items: [] }),
      replaceItems: (items) => set({ items: items.map((item) => ({ ...item, quantity: clampCartQuantity(item.quantity) })) }),

      getCartTotal: () => {
        return roundMoney(get().items.reduce((total, item) => total + item.price * item.quantity, 0));
      },
    }),
    {
      name: "dfl-cart-storage",
      storage: createJSONStorage(() => deviceStorage),
      merge: (stored, current) => ({ ...current, items: readStoredCartItems((stored as { items?: unknown } | undefined)?.items) }),
    }
  )
);
