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
  title: string;
  message?: string;
  kind?: "add" | "remove" | "restore" | "warning" | "info";
  actionLabel?: string;
  onAction?: () => void;
};

interface UIStore {
  cartToast: CartToastState | null;
  showCartToast: (toast: CartToastState) => void;
  hideCartToast: () => void;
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

export const useUIStore = create<UIStore>((set,get) => ({
  cartToast: null,
  showCartToast: (toast) => set({ cartToast: toast }),
  hideCartToast: () => set({ cartToast: null }),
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
