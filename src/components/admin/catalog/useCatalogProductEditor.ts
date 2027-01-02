"use client";

/** Abrir, fechar, salvar e pausar produto; envio de foto. */
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { flagFieldSoon } from "@/lib/fieldFeedback";
import { takeAdminFocus } from "@/lib/adminFocus";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { auth } from "@/lib/firebase";
import { prepareCatalogImage, prepareCatalogThumb } from "@/lib/catalogImageClient";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { type Product } from "@/data/products";
import { CATALOG_PRODUCTS_COLLECTION } from "@/lib/catalog";
import { checkOffer } from "@/lib/offerCheck";
import { validateBundleItems } from "@/lib/catalogComposition";
import { addonPolicy } from "@/lib/catalogAddonPolicy";
import { productGroupConfiguration } from "@/lib/catalogModifierGroups";
import { type CatalogRemovableIngredient, parseCatalogRemovableIngredients } from "@/lib/catalogRemovableIngredients";
import { ProductDraft, draftFromProduct, slugify, parseMoneyInput, nextId } from "@/components/admin/catalog/catalogShared";
import { useAdminDraft } from "@/components/admin/useAdminDraft";
import { clearDraft } from "@/lib/adminDraft";
import type { useCatalogMaintenance } from "@/components/admin/catalog/useCatalogMaintenance";

/** O produto como está gravado, no formato que o servidor aceita. */
function productPayload(product: Product) {
  return {
    id: product.id, name: product.name, description: product.description, price: product.price,
    oldPrice: product.oldPrice ?? null, image: product.image, category: product.category,
    disponivel: product.disponivel !== false, isSuggestion: Boolean(product.isSuggestion), promoPlacement: product.promoPlacement ?? null,
    sortOrder: product.sortOrder ?? null, addonIds: product.addonIds ?? null,
    minAddonSelections: product.minAddonSelections ?? 0, maxAddonSelections: product.maxAddonSelections ?? 20,
    addonGroups: product.addonGroups ?? null,
    detailsTitle: product.detailsTitle ?? null, detailsItems: product.detailsItems ?? [],
    removableIngredients: product.removableIngredients ?? [],
    includedExtras: product.includedExtras ?? null, bundleItems: product.bundleItems ?? null,
    publicSlug: product.publicSlug ?? null, publicSection: product.publicSection ?? null,
    upsellProductId: product.upsellProductId ?? null, upsellUnitPrice: product.upsellUnitPrice ?? null,
    updatedAt: new Date().toISOString(),
  };
}

const writtenAt = async (id: string): Promise<number | null> => {
  const snapshot = await getDoc(doc(db, CATALOG_PRODUCTS_COLLECTION, id)).catch(() => null);
  return (snapshot?.data()?.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? null;
};

export function useCatalogProductEditor(m: ReturnType<typeof useCatalogMaintenance>) {
  const { offerNotes, setOfferNotes, products, addons, categories, productDraft, setProductDraft, productMode, setProductMode, pauseNotes, setPauseNotes, pauseRequest, busy, setBusy, imageUploading, setImageUploading, setMessage, setAdvancedProduct, setShowAddonChoices, setProductStep, saveProductBusy, productBaseline, confirmProductClose, confirmOffer, categoryDraft, setCategoryDraft } = m;
  const draftName = productDraft && productMode ? `product:${productMode === "edit" ? productDraft.id : "new"}` : null;
  const stored = useAdminDraft<ProductDraft>(draftName, productDraft, productBaseline.current);
  const recoverDraft = () => { if (stored.recoverable) setProductDraft(stored.recoverable); };
  // Última edição salva nesta abertura do cardápio, para desfazer enquanto ninguém mexeu depois.
  const [lastSave, setLastSave] = useState<{ before: Product; mark: number } | null>(null);
  const undoProductSave = async () => {
    if (!lastSave) return;
    const { before, mark } = lastSave;
    setLastSave(null);
    setBusy(`product-${before.id}`);
    try {
      if (await writtenAt(before.id) !== mark) return setMessage("Não desfiz: o produto mudou depois disso. Nada foi alterado.");
      await mutateCatalog({ action: "saveProduct", id: before.id, data: { ...productPayload(before), thumbImage: before.thumbImage ?? null, ingredientsComplete: before.ingredientsComplete === true, noRemovalsAllowed: before.noRemovalsAllowed === true } });
      setMessage(`${before.name} voltou como estava.`);
    } catch (error) {
      console.error(error);
      setMessage(adminErrorMessage(error, "Não foi possível desfazer."));
    } finally {
      setBusy("");
    }
  };
  const openCreateProduct = () => {
    setProductMode("create");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    const draft: ProductDraft = { id: "", name: "", description: "", price: "", oldPrice: "", image: "", thumbImage: "", category: categories.find((category) => category.active)?.id ?? "tradicionais", disponivel: true, isSuggestion: false, showInOffers: false, sortOrder: "", addonIds: undefined, minAddonSelections: "0", maxAddonSelections: "20", addonGroups: [], detailsTitle: "", detailsItems: "", removableIngredients: [], ingredientsComplete: false, noRemovalsAllowed: false, includedExtras: "", bundleItems: [], publicSlug: "", publicSection: "", upsellProductId: "", upsellUnitPrice: "" };
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };
  // DFL-R89-ADMIN-MACRO: usa apenas texto, categoria e regras de adicionais como ponto de partida.
  // Nao replica identificador, foto, preco, promocao ou vinculos de combo.
  const openSimilarProduct = (product: Product) => {
    const base = draftFromProduct(product);
    const draft: ProductDraft = {
      ...base, id: "", name: "", price: "", oldPrice: "", image: "", thumbImage: "", sortOrder: "",
      disponivel: false, isSuggestion: false, showInOffers: false,
      bundleItems: [], detailsTitle: "", removableIngredients: [], ingredientsComplete: false, noRemovalsAllowed: false, publicSlug: "", publicSection: "",
      upsellProductId: "", upsellUnitPrice: "",
    };
    setProductMode("create");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };
  const openEditProduct = (product: Product) => {
    setProductMode("edit");
    setAdvancedProduct(false);
    setShowAddonChoices(false);
    setProductStep("essencial");
    const note = pauseNotes[product.id];
    const draft = { ...draftFromProduct(product), offerReason: offerNotes[product.id] ?? "", pauseReason: product.disponivel ? "" : note?.reason ?? "", pauseReturn: product.disponivel ? "" : note?.returnOn ?? "" };
    productBaseline.current = JSON.stringify(draft);
    setProductDraft(draft);
    setMessage("");
  };
  // Chegada pelo Bão Gestor: abre o produto pedido já na etapa dos ingredientes.
  useEffect(() => {
    if (!products.length) return;
    const wanted = takeAdminFocus("productId");
    const product = wanted ? products.find((item) => item.id === wanted) : null;
    if (product) { openEditProduct(product); setProductStep("conteudo"); }
  }, [products]);
  const closeProductEditor = async () => {
    if (busy.startsWith("product-") || imageUploading) return;
    if (productDraft && JSON.stringify(productDraft) !== productBaseline.current) {
      const approved = await confirmProductClose({
        title: "Descartar alterações do produto?",
        message: "Existem alterações ainda não salvas. Ao sair, os campos editados serão perdidos. Fotos já enviadas permanecem no armazenamento.",
        tone: "warning",
        confirmLabel: "Descartar alterações",
        cancelLabel: "Continuar editando",
      });
      if (!approved) return;
    }
    if (draftName) clearDraft(draftName);
    setProductDraft(null);
    setProductMode(null);
    productBaseline.current = "";
  };
  const uploadProductImage = async (file: File) => {
    if (!productDraft || imageUploading) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Use uma imagem JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("A imagem precisa ter no máximo 5 MB.");
      return;
    }

    setImageUploading(true);
    setMessage("");
    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error("ADMIN_AUTH_REQUIRED");
      const token = await user.getIdToken();
      const prepared = await prepareCatalogImage(file);
      const form = new FormData();
      form.set("file", prepared);
      form.set("productId", productDraft.id || slugify(productDraft.name) || "produto");
      form.set("mediaCategory",productDraft.bundleItems.length?"combos":productDraft.category);
      const response = await fetch("/api/admin/catalog-image", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const payload = await response.json().catch(() => null) as { ok?: boolean; path?: string; error?: string; redundancy?: string } | null;
      if (!response.ok || !payload?.ok || !payload.path) {
        if (payload?.error === "GITHUB_UPLOAD_NOT_CONFIGURED") {
          setMessage("Upload automático ainda não configurado no servidor. O campo de caminho continua disponível.");
          return;
        }
        throw new Error(payload?.error || "IMAGE_UPLOAD_FAILED");
      }
      // Miniatura opcional: se falhar, a foto principal segue valida e os cards usam a foto grande.
      let thumbPath = "";
      try {
        const thumbForm = new FormData();
        thumbForm.set("file", await prepareCatalogThumb(file));
        thumbForm.set("productId", productDraft.id || slugify(productDraft.name) || "produto");
        thumbForm.set("mediaCategory", productDraft.bundleItems.length ? "combos" : productDraft.category);
        thumbForm.set("variant", "thumb");
        const thumbResponse = await fetch("/api/admin/catalog-image", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: thumbForm });
        const thumbPayload = await thumbResponse.json().catch(() => null) as { ok?: boolean; path?: string } | null;
        if (thumbResponse.ok && thumbPayload?.ok && thumbPayload.path) thumbPath = thumbPayload.path;
      } catch (thumbError) { console.error(thumbError); }
      setProductDraft((current) => current ? { ...current, image: payload.path!, thumbImage: thumbPath } : current);
      setMessage((payload.redundancy==="verified"?"Imagem enviada com duas cópias verificadas.":"Imagem enviada pelo armazenamento existente; cópia R2 ainda não certificada.")+(thumbPath?" Miniatura criada.":" Miniatura não criada; os cards usarão a foto grande."));
    } catch (error) {
      console.error(error);
      setMessage("Não foi possível enviar a imagem. Você ainda pode informar o caminho manualmente.");
    } finally {
      setImageUploading(false);
    }
  };
  const saveProduct = async () => {
    if (!productDraft || !productMode || saveProductBusy.current || imageUploading) return;
    saveProductBusy.current = true;
    try {
      await persistProductDraft();
    } finally {
      saveProductBusy.current = false;
    }
  };
  const persistProductDraft = async () => {
    if (!productDraft || !productMode) return;
    const price = parseMoneyInput(productDraft.price);
    const oldPrice = productDraft.oldPrice.trim() ? parseMoneyInput(productDraft.oldPrice) : null;
    const sortOrder = productDraft.sortOrder.trim() ? Number(productDraft.sortOrder) : null;
    const upsellUnitPrice = productDraft.upsellUnitPrice.trim() ? parseMoneyInput(productDraft.upsellUnitPrice) : null;
    const policy = addonPolicy({minAddonSelections: Number(productDraft.minAddonSelections),maxAddonSelections: Number(productDraft.maxAddonSelections)});
    if (!policy.valid || !productDraft.minAddonSelections.trim() || !productDraft.maxAddonSelections.trim()) {
      setProductStep("venda");setShowAddonChoices(true);
      return setMessage("Revise os adicionais: mínimo e máximo devem ser números inteiros entre 0 e 20, com mínimo menor ou igual ao máximo.");
    }
    const groupPolicy=productGroupConfiguration({minAddonSelections:policy.min,maxAddonSelections:policy.max,addonGroups:productDraft.addonGroups});
    if(!groupPolicy.valid){setProductStep("venda");setShowAddonChoices(true);return setMessage(groupPolicy.reason);}
    const allowedSet=new Set(productDraft.addonIds===undefined?addons.map(a=>a.id):productDraft.addonIds);
    const invalidGroupOption=productDraft.addonGroups.some(group=>group.addonIds.some(id=>!allowedSet.has(id)||addons.find(a=>a.id===id)?.disponivel===false));
    if(invalidGroupOption){setProductStep("venda");setShowAddonChoices(true);return setMessage("Um grupo utiliza adicional não permitido, pausado ou não encontrado. Revise as opções.");}
    if (productDraft.category === "bebidas" && productDraft.addonGroups.length){setProductStep("venda");return setMessage("Bebidas não aceitam grupos de adicionais neste catálogo.");}
    if (productDraft.category === "bebidas" && policy.min > 0) {
      setProductStep("venda"); return setMessage("Bebidas não têm adicionais neste catálogo. Use mínimo zero.");
    }
    const selectableCount = productDraft.category === "bebidas" ? 0 : (productDraft.addonIds === undefined ? addons.length : addons.filter(item => productDraft.addonIds?.includes(item.id)).length);
    if (policy.min > selectableCount) {setProductStep("venda");setShowAddonChoices(true);return setMessage(`Você exige ${policy.min} adicionais, mas só há ${selectableCount} opções permitidas.`);}
    if (productDraft.upsellProductId && (products.find(p=>p.id===productDraft.upsellProductId)?.minAddonSelections ?? 0)>0) {
      setProductStep("opcoes");return setMessage("O produto Turbine exige personalização e não pode ser adicionado automaticamente.");
    }

    if (!productDraft.name.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-name"]'); return setMessage("Informe o nome do produto."); }
    if (!productDraft.description.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-description"]'); return setMessage("Informe a descrição do produto."); }
    if (!productDraft.image.trim()) { setProductStep("essencial"); flagFieldSoon('[data-field="product-image"]'); return setMessage("Selecione a foto do produto."); }
    if (price === null || price < 0) { setProductStep("venda"); flagFieldSoon('[data-field="product-price"]'); return setMessage("Informe um preço válido."); }
    if (oldPrice !== null && oldPrice < 0) { setProductStep("venda"); return setMessage("Preço anterior inválido."); }
    if (oldPrice !== null && oldPrice <= price) { setProductStep("venda"); return setMessage("Para criar promoção, o preço anterior precisa ser maior que o preço atual."); }
    if(productDraft.upsellProductId && (!products.some(p=>p.id===productDraft.upsellProductId)||productDraft.upsellProductId===productDraft.id)) return setMessage("Selecione um produto válido para o upsell.");
    if(productDraft.upsellProductId && (upsellUnitPrice===null||upsellUnitPrice<0)) { setAdvancedProduct(true); setProductStep("opcoes"); return setMessage("Informe o preço especial da oferta na etapa Opções, ou escolha “Sem oferta”."); }
    const bundleValidation = validateBundleItems(productDraft.bundleItems, new Set(products.map((item) => item.id)));
    if (!bundleValidation.valid) return setMessage(bundleValidation.errors[0] || "Revise a composição inclusa.");
    if (productDraft.bundleItems.some((item) => item.productId === productDraft.id)) return setMessage("O produto não pode incluir ele mesmo na composição.");
    let validatedRemovals:CatalogRemovableIngredient[]=[];
    try{validatedRemovals=parseCatalogRemovableIngredients(productDraft.removableIngredients,productDraft.detailsItems.split("\n").map(x=>x.trim()).filter(Boolean),productDraft.category,productDraft.bundleItems);}catch{setProductStep("conteudo");return setMessage("Ingredientes removíveis incompatíveis com o cadastro. Revise a seleção ou a composição.");}

    const duplicate = products.find((item) =>
      item.id !== productDraft.id && item.category === productDraft.category &&
      item.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR") ===
      productDraft.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR")
    );
    if (productMode === "create" && duplicate) {
      setProductStep("essencial");
      return setMessage(`Já existe um produto chamado ${duplicate.name} nesta categoria. Edite o existente para evitar duplicidade.`);
    }
    if (productDraft.disponivel && categories.find((item) => item.id === productDraft.category)?.active === false) {
      setProductStep("essencial");
      return setMessage("Esta categoria está oculta. Reative a categoria ou pause o produto antes de salvar.");
    }
    // Só pergunta quando ESTA edição cria a repetição (composição, preço ou disponibilidade mudou).
    const offer = checkOffer({ name: productDraft.name, detailsItems: productDraft.detailsItems.split("\n").map((x) => x.trim()).filter(Boolean), id: productMode === "edit" ? productDraft.id : "", price, oldPrice, disponivel: productDraft.disponivel, bundleItems: productDraft.bundleItems }, products);
    const before = productMode === "edit" ? products.find((item) => item.id === productDraft.id) : undefined;
    const offerChanged = !before || before.price !== price || before.disponivel === false || JSON.stringify((before.bundleItems ?? []).map((i) => [i.productId, i.quantity, i.note ?? ""])) !== JSON.stringify(productDraft.bundleItems.map((i) => [i.productId, i.quantity, i.note ?? ""]));
    if (offer.equivalents.length && offerChanged && !(await confirmOffer({ title: "Oferta repetida no cardápio", message: `${offer.equivalents.map((o) => o.name).join(", ")} tem a mesma composição. O cliente vai ver as duas.`, confirmLabel: "Salvar mesmo assim" }))) { setProductStep("venda"); return; }

    const usedIds = new Set(products.map((product) => product.id));
    const id = productMode === "edit" ? productDraft.id : nextId(productDraft.name, usedIds);

    setBusy(`product-${id}`);
    try {
      const payload: Record<string, unknown> = {
        id,
        name: productDraft.name.trim(),
        description: productDraft.description.trim(),
        price,
        oldPrice: oldPrice ?? null,
        image: productDraft.image.trim(),
        thumbImage: productDraft.thumbImage.trim() || null,
        category: productDraft.category,
        disponivel: productDraft.disponivel,
        isSuggestion: productDraft.isSuggestion,
        promoPlacement: productDraft.showInOffers ? "home_showcase" : "none",
        sortOrder: sortOrder !== null && Number.isFinite(sortOrder) ? sortOrder : null,
        minAddonSelections: policy.min,
        maxAddonSelections: policy.max,
        addonGroups: productDraft.addonGroups.length?productDraft.addonGroups:null,
        detailsTitle: productDraft.detailsTitle.trim() || null,
        detailsItems: productDraft.detailsItems.split("\n").map((item) => item.trim()).filter(Boolean),
        removableIngredients: validatedRemovals,
        ingredientsComplete: productDraft.ingredientsComplete && productDraft.detailsItems.trim().length > 0,
        noRemovalsAllowed: productDraft.noRemovalsAllowed && validatedRemovals.length === 0 && productDraft.detailsItems.trim().length > 0,
        includedExtras: productDraft.includedExtras.trim() || null,
        bundleItems: productDraft.bundleItems.length ? productDraft.bundleItems.map((item) => ({ productId: item.productId, quantity: Math.max(1, Math.trunc(item.quantity || 1)), ...(item.note.trim() ? { note: item.note.trim() } : {}) })) : null,
        publicSlug: slugify(productDraft.publicSlug) || null,
        publicSection: slugify(productDraft.publicSection) || null,
        upsellProductId: productDraft.upsellProductId || null,
        upsellUnitPrice: productDraft.upsellProductId && upsellUnitPrice !== null ? upsellUnitPrice : null,
        updatedAt: new Date().toISOString(),
      };

      if (productDraft.category === "bebidas") payload.addonIds = [];
      else payload.addonIds = productDraft.addonIds ?? null;

      await mutateCatalog({ action: "saveProduct", id, data: payload });
      if (draftName) clearDraft(draftName);
      // Foto trocada pode já estar na fila de descarte: aí não se oferece voltar.
      const mark = before && before.image === payload.image ? await writtenAt(id) : null;
      setLastSave(before && mark ? { before, mark } : null);
      let noteFailed = false;
      const kept = (productDraft.offerReason ?? "").trim();
      if (kept !== (offerNotes[id] ?? "")) {
        const saved = await pauseRequest({ method: "PUT", body: JSON.stringify({ id, offerReason: kept }) }).catch(() => null);
        if (saved?.ok) setOfferNotes((all) => ({ ...all, [id]: kept }));
      }
      if (productMode === "edit" && !productDraft.disponivel) {
        const note = { reason: productDraft.pauseReason ?? "", returnOn: productDraft.pauseReturn ?? "" };
        const saved = await pauseRequest({ method: "PUT", body: JSON.stringify({ id, ...note }) }).catch(() => null);
        if (saved?.ok) setPauseNotes((all) => { const next = { ...all }; if (saved.note) next[id] = saved.note; else delete next[id]; return next; });
        else noteFailed = true;
      }
      productBaseline.current = "";
      setProductDraft(null);
      setProductMode(null);
      setMessage(noteFailed ? "Produto salvo, mas o motivo da pausa não foi guardado." : productMode === "create" ? `Produto criado com ID ${id}.` : "Produto atualizado.");
    } catch (error) {
      console.error(error);
      setMessage(adminErrorMessage(error, "Não foi possível salvar o produto."));
    } finally {
      setBusy("");
    }
  };
  const toggleProduct = async (product: Product) => {
    setBusy(`toggle-${product.id}`);
    try {
      await mutateCatalog({ action: "toggleProduct", id: product.id, data: {
        ...productPayload(product), disponivel: !product.disponivel,
        sortOrder: product.disponivel ? product.sortOrder ?? null :
           Math.max(0, ...products.filter(item => item.category === product.category && item.id !== product.id && item.disponivel !== false)
             .map(item => Number.isFinite(item.sortOrder) ? Number(item.sortOrder) : 0)) + 10,
      } });
      setMessage(product.disponivel ? "Produto pausado." : "Produto reativado.");
    } catch (error) {
      console.error(error);
      setMessage(adminErrorMessage(error, "Falha ao alterar a disponibilidade."));
    } finally {
      setBusy("");
    }
  };
  const saveCategory = async () => {
    if (!categoryDraft) return;
    const label = categoryDraft.label.trim();
    if (!label) { flagFieldSoon('[data-field="category-label"]'); return setMessage("Informe o nome da categoria."); }
    const id = categoryDraft.mode === "edit" ? categoryDraft.id : slugify(label);
    if (!id) return setMessage("Nome de categoria inválido.");
    if (categoryDraft.mode === "create" && categories.some((category) => category.id === id)) return setMessage("Já existe uma categoria com esse nome.");
    setBusy(`category-${id}`);
    try {
      const existing = categories.find((category) => category.id === id);
      await mutateCatalog({ action: "saveCategory", id, data: { id, label, active: existing?.active ?? true, sortOrder: existing?.sortOrder ?? (categories.length ? Math.max(...categories.map((category) => category.sortOrder)) + 10 : 0), updatedAt: new Date().toISOString() } });
      setCategoryDraft(null); setMessage(categoryDraft.mode === "create" ? "Categoria criada." : "Categoria atualizada.");
    } catch (error) { console.error(error); setMessage(adminErrorMessage(error, "Não foi possível salvar a categoria.")); }
    finally { setBusy(""); }
  };

  return { ...m, lastSave, undoProductSave, recoverableDraft: stored.recoverable, recoverDraft, discardDraft: stored.discard, openCreateProduct, openSimilarProduct, openEditProduct, closeProductEditor, uploadProductImage, saveProduct, toggleProduct, saveCategory };
}
