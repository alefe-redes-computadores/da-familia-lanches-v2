"use client";

/** Criar, editar, salvar e pausar adicionais. */
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { type Addon } from "@/data/addons";
import { AddonDraft, draftFromAddon, parseMoneyInput, nextId } from "@/components/admin/catalog/catalogShared";
import type { useCatalogCategoryActions } from "@/components/admin/catalog/useCatalogCategoryActions";

export function useCatalogAddonActions(m: ReturnType<typeof useCatalogCategoryActions>) {
  const { allAddons, addonDraft, setAddonDraft, addonMode, setAddonMode, busy, setBusy, setMessage, addonBaseline, confirmProductClose } = m;
  const openCreateAddon = () => {
    setAddonMode("create");
    const draft: AddonDraft = { id: "", name: "", price: "", disponivel: true, sortOrder: "" };
    addonBaseline.current = JSON.stringify(draft);
    setAddonDraft(draft);
    setMessage("");
  };
  const openEditAddon = (addon: Addon) => {
    setAddonMode("edit");
    const draft = draftFromAddon(addon);
    addonBaseline.current = JSON.stringify(draft);
    setAddonDraft(draft);
    setMessage("");
  };
  const closeAddonEditor = async () => {
    if (busy.startsWith("addon-")) return;
    if (addonDraft && JSON.stringify(addonDraft) !== addonBaseline.current) {
      const approved = await confirmProductClose({
        title: "Descartar alterações do adicional?",
        message: "Nome, preço e disponibilidade ainda não foram salvos.",
        tone: "warning", confirmLabel: "Descartar alterações", cancelLabel: "Continuar editando",
      });
      if (!approved) return;
    }
    addonBaseline.current = "";
    setAddonDraft(null);
    setAddonMode(null);
  };
  const saveAddon = async () => {
    if (!addonDraft || !addonMode) return;
    const price = parseMoneyInput(addonDraft.price);
    const sortOrder = addonDraft.sortOrder.trim() ? Number(addonDraft.sortOrder) : null;
    if (!addonDraft.name.trim()) { flagFieldSoon('[data-field="addon-name"]'); return setMessage("Informe o nome do adicional."); }
    // DFL-R98-MACRO-FINAL: impedir duplicatas acidentais de adicionais antes da gravacao.
    const addonNameKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g, " ");
    if (allAddons.some((item) => item.id !== addonDraft.id && addonNameKey(item.name) === addonNameKey(addonDraft.name)))
      return setMessage("Já existe um adicional com esse nome. Edite o existente para evitar duplicidade.");
    if (price === null || price < 0) { flagFieldSoon('[data-field="addon-price"]'); return setMessage("Informe um preço válido para o adicional."); }

    const usedIds = new Set(allAddons.map((addon) => addon.id));
    const id = addonMode === "edit" ? addonDraft.id : nextId(addonDraft.name, usedIds);

    setBusy(`addon-${id}`);
    try {
      await mutateCatalog({ action: "toggleAddon", id: id, data: {
        id,
        name: addonDraft.name.trim(),
        price,
        disponivel: addonDraft.disponivel,
        sortOrder: sortOrder !== null && Number.isFinite(sortOrder) ? sortOrder : null,
        updatedAt: new Date().toISOString(),
      } });
      addonBaseline.current = "";
      setAddonDraft(null);
      setAddonMode(null);
      setMessage(addonMode === "create" ? `Adicional criado com ID ${id}.` : "Adicional atualizado.");
    } catch (error) {
      console.error(error);
      setMessage(adminErrorMessage(error, "Não foi possível salvar o adicional."));
    } finally {
      setBusy("");
    }
  };
  const toggleAddon = async (addon: Addon) => {
    setBusy(`addon-toggle-${addon.id}`);
    try {
      await mutateCatalog({ action: "toggleAddon", id: addon.id, data: {
        id: addon.id,
        name: addon.name,
        price: addon.price,
        disponivel: addon.disponivel === false,
        sortOrder: addon.sortOrder ?? null,
        updatedAt: new Date().toISOString(),
      } });
      setMessage(addon.disponivel === false ? "Adicional reativado." : "Adicional pausado.");
    } catch (error) {
      console.error(error);
      setMessage("Falha ao alterar o adicional.");
    } finally {
      setBusy("");
    }
  };

  return { ...m, openCreateAddon, openEditAddon, closeAddonEditor, saveAddon, toggleAddon };
}
