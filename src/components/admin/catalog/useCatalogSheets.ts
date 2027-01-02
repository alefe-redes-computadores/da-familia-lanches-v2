"use client";

/** Foco e teclado das janelas de edição. */
import { useDialogKeys } from "@/hooks/useDialogKeys";
import { useRef } from "react";
import type { useCatalogAddonActions } from "@/components/admin/catalog/useCatalogAddonActions";

export function useCatalogSheets(m: ReturnType<typeof useCatalogAddonActions>) {
  const { productDraft, productMode, addonDraft, addonMode, categoryDraft, setCategoryDraft, closeProductEditor, closeAddonEditor } = m;
  const categorySheetRef = useRef<HTMLElement>(null), productSheetRef = useRef<HTMLElement>(null), addonSheetRef = useRef<HTMLElement>(null);
  useDialogKeys(categorySheetRef, () => setCategoryDraft(null), Boolean(categoryDraft));
  useDialogKeys(productSheetRef, () => { void closeProductEditor(); }, Boolean(productDraft && productMode));
  useDialogKeys(addonSheetRef, () => { void closeAddonEditor(); }, Boolean(addonDraft && addonMode));

  return { ...m, categorySheetRef, productSheetRef, addonSheetRef };
}
