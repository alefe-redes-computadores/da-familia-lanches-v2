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

interface CartState {
  items: CartItem[];
  
  // A função addItem agora recebe opcionais (adicionais e obs)
  addItem: (product: Product, quantity?: number, addons?: Addon[], obs?: string, commercial?: { upsellSourceId?: string; unitPrice?: number; unitRemovals?: Array<{ unit: number; removed: string[] }>; unitAdditions?: Array<{ unit: number; added: string[] }> }) => void;
  
  removeItem: (cartId: string) => void; // Remove pelo ID único
  restoreItem: (item: CartItem) => void;
  increaseQtd: (cartId: string) => void;
  decreaseQtd: (cartId: string) => void;
  clearCart: () => void;
  replaceItems: (items: CartItem[]) => void;
  getCartTotal: () => number;
}

const clampCartQuantity = (value: number) => Math.min(30, Math.max(1, Math.trunc(Number(value) || 1)));

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product, quantity = 1, addons = [], obs = "", commercial = {}) => {
        set((state) => {
          // Preço base + soma dos adicionais
          const addonsTotal = addons.reduce((acc, ad) => acc + ad.price, 0);
          const commercialPrice = commercial.upsellSourceId && Number.isFinite(commercial.unitPrice) && Number(commercial.unitPrice) >= 0 ? Number(commercial.unitPrice) : Number(product.price);
          const finalPrice = commercialPrice + addonsTotal;

          // Cria um ID único baseado nas escolhas (Garante que itens iguais se juntem, mas diferentes fiquem separados)
          // Ex: "uai-bacon-ovo-semcebola"
          const addonsId = addons.map(a => a.id).sort().join("-");
          const commercialKey = commercial.upsellSourceId ? `upsell:${commercial.upsellSourceId}` : "regular";
          const uniqueId = `${product.id}|${addonsId}|${obs.trim()}|${commercialKey}`;

          const existingItem = state.items.find((i) => i.cartId === uniqueId);

          if (existingItem) {
            return {
              items: state.items.map((i) =>
                i.cartId === uniqueId
                  ? { ...i, quantity: clampCartQuantity(i.quantity + quantity) }
                  : i
              ),
            };
          }

          return {
            items: [
              ...state.items,
              { 
                ...product, 
                cartId: uniqueId, // O segredo está aqui
                quantity: clampCartQuantity(quantity),
                price: finalPrice, // O preço salvo já é o (Unitário + Adicionais)
                selectedAddons: addons,
                observation: obs,
                ...(commercial.upsellSourceId ? { upsellSourceId: commercial.upsellSourceId } : {}),
                ...(commercial.unitRemovals?.length ? { unitRemovals: commercial.unitRemovals } : {}),
                ...(commercial.unitAdditions?.length ? { unitAdditions: commercial.unitAdditions } : {})
              },
            ],
          };
        });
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
