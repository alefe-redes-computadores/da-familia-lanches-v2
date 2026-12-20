"use client";

import { create } from "zustand";

export type ModalType =
  | "cart"
  | "checkout"
  | "product-details"
  | "login"
  | "login-prompt"
  | "orders"
  | "order-success"
  | "rewards"
  | "account"
  | "terms"
  | "menu"
  | null;

export type CartToastState = {
  /** Gerado pela loja ao exibir; use para fechar um aviso específico. */
  id?: number;
  title: string;
  message?: string;
  kind?: "add" | "remove" | "restore" | "warning" | "info";
  actionLabel?: string;
  onAction?: () => void;
};

interface UIStore {
  /** Pilha de avisos: o mais recente primeiro, no máximo 3 visíveis. */
  cartToasts: CartToastState[];
  showCartToast: (toast: CartToastState) => void;
  /** Sem id fecha todos; com id fecha só aquele aviso. */
  hideCartToast: (id?: number) => void;
  isMobileMenuOpen: boolean;
  toggleMobileMenu: () => void;
  closeMobileMenu: () => void;
  assistOpen: boolean;
  openAssist: () => boolean;
  closeAssist: () => void;
  activeModal: ModalType;
  modalData: unknown;
  openModal: (type: ModalType, data?: unknown) => void;
  closeModal: () => void;
}

let toastSeq = 0;
const MAX_TOASTS = 3;

export const useUIStore = create<UIStore>((set,get) => ({
  cartToasts: [],
  showCartToast: (toast) => set((state) => {
    // Mesmo aviso repetido não empilha: o novo substitui o antigo.
    const rest = state.cartToasts.filter((item) => !(item.title === toast.title && item.message === toast.message));
    toastSeq += 1;
    return { cartToasts: [{ ...toast, id: toastSeq }, ...rest].slice(0, MAX_TOASTS) };
  }),
  hideCartToast: (id) => set((state) => ({ cartToasts: id === undefined ? [] : state.cartToasts.filter((item) => item.id !== id) })),
  isMobileMenuOpen: false,
  toggleMobileMenu: () => set((state) => ({ isMobileMenuOpen: !state.isMobileMenuOpen })),
  closeMobileMenu: () => set({ isMobileMenuOpen: false }),
  assistOpen: false,
  openAssist:()=>{const state=get();if(state.activeModal&&state.activeModal!=="menu")return false;set({assistOpen:true,activeModal:null,modalData:null,isMobileMenuOpen:false});return true;},
  closeAssist:()=>set({assistOpen:false}),
  activeModal: null,
  modalData: null,
  openModal: (type, data = null) => set({ activeModal: type, modalData: data, assistOpen:false, isMobileMenuOpen:false }),
  closeModal: () => set({ activeModal: null, modalData: null }),
}));
