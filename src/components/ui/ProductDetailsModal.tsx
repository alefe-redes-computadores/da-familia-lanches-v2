"use client";
import { pausedReason } from "@/lib/comboAvailability";
import { plural } from "@/lib/plural";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { ingredientName, removalLabels, removedPortions, withRemovedPortions } from "@/lib/catalogRemovableIngredients";
import { DflButton } from "@/components/ui/DflButton";
import { DflSegmented } from "@/components/ui/form/DflForm";
import { BaoNote } from "@/components/ui/BaoNote";

import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { useVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { useCatalogCategories } from "@/hooks/useCatalogCategories";
import { featuredCampaignProduct } from "@/lib/visualCampaignProduct";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Plus, SquareArrowOutUpRight, ShoppingBag } from "lucide-react";
import type { Addon } from "@/data/addons";
import type { Product } from "@/data/products";
import { useCatalog } from "@/hooks/useCatalog";
import { availableAddonsForProduct } from "@/lib/catalog";
import { addonUnitCount, clientAddonQuantityEnabled, groupAddonUnits } from "@/lib/addonQuantity";
import { coverageLabel, eligiblePortions } from "@/lib/comboPortions";
import { addonPolicy, addonPolicyHint, validAddonSelection } from "@/lib/catalogAddonPolicy";
import { inspectProductSelections } from "@/lib/catalogModifierGroups";
import { AddonGroupsChoices } from "./AddonGroupsChoices";
import { normalizeText } from "@/lib/comboSuggest";
import { impliedNameItems, resolveBundleItems, unlistedDetailsItems } from "@/lib/catalogComposition";
import { useCartStore } from "@/store/cart.store";
import { remainingUpsellUnits } from "@/lib/upsellEntitlement";
import { useUIStore } from "@/store/ui";
import { ModalBase } from "./ModalBase";
import { CartToast } from "./CartToast";
import styles from "./ProductDetailsModal.module.css";
import { haptic } from "@/lib/haptics";
import { drinkAdvice, modalAdvice, pricePerLitre, pricePerSandwich, removalNote } from "@/lib/baoAdvisor";
import { addonDistribution } from "@/lib/orderComposition";
import { COMBO_NOTE_MAX, comboUnits, describeUnitChoices, unitAccepts, placeLoosePortions, trimPlacedPortions } from "@/lib/comboRemovals";
import { ComboRemovals, RemovalList } from "@/components/ui/ComboRemovals";
import { clearProductDraft, readProductDraft, reconcileDraft, saveProductDraft } from "@/lib/productDraft";
import { useAuthStore } from "@/store/auth.store";
import { productHref } from "@/lib/productRoutes";
import { DflNotice } from "@/components/ui/DflNotice";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function uniqueDetails(values: string[] | undefined): string[] {
  const seen = new Set<string>();
  return (values ?? []).filter((value) => {
    const key = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function money(value: number) {
  return BRL.format(value);
}

export function ProductDetailsModal() {
  const closeModal = useUIStore((s) => s.closeModal);
  const openModal = useUIStore((s) => s.openModal);
  const showCartToast = useUIStore((s) => s.showCartToast);
  const modalData = useUIStore((s) => s.modalData);
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const restoreItem = useCartStore((s) => s.restoreItem);
  const replaceItems = useCartStore((s) => s.replaceItems);
  const cartItems = useCartStore((s) => s.items);
  const { addons, products, loading, error, source } = useCatalog({ sellable: true });
  const { activeCategories } = useCatalogCategories();
  const campaign = useVisualCampaign();
  const intent = useUIStore.getState().productIntent;
  // Fechou sem adicionar: ao reabrir o mesmo item nesta visita, as escolhas voltam (um pedido vindo do Bão tem prioridade).
  const owner = useAuthStore((s) => s.currentUser?.uid) ?? "anon";
  const [restored] = useState(() => {
    const start = modalData as Product | null;
    const saved = intent || !start ? null : readProductDraft(owner, start.id);
    // Confere contra o cardápio de agora: o que saiu não volta escondido.
    return saved && start ? reconcileDraft(saved, start, new Set(availableAddonsForProduct(start, addons).filter((a) => a.disponivel === true).map((a) => a.id)), addonPolicy(start).max) : null;
  });
  const draft = restored?.draft ?? null;
  const [quantity, setQuantity] = useState(() => { const asked = intent?.quantity; return Number.isInteger(asked) ? Math.min(30, Math.max(1, asked as number)) : draft?.quantity ?? 1; });
  const [removed, setRemoved] = useState<string[]>(() => intent?.unitKeys ?? draft?.removed ?? (modalData as Product | null)?.removableIngredients?.filter((item) => intent?.removed?.includes(item.label)).map((item) => item.id) ?? []);
  const [resumed, setResumed] = useState(() => draft !== null);
  // O pedido feito na conversa com o Bão já vem no item (o cliente vê e pode ajustar): "sem cebola" no recado, "adicionar bacon" como 1 porção.
  const [selectedAddonDraft, setSelectedAddons] = useState<Addon[]>(() => {
    const term = intent?.addonTerm?.trim().toLowerCase();
    const start = modalData as Product | null;
    const chosen = intent?.addonIds ?? draft?.addonIds;
    if (chosen) return chosen.flatMap((id) => { const found = addons.find((addon) => addon.id === id); return found ? [found] : []; });
    if (!term || !start) return [];
    const plainText = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    // Só escolhe quando há uma única correspondência; com mais de uma (ex.: "Bacon" e "Bacon duplo") a escolha fica com o cliente.
    const matches = availableAddonsForProduct(start, addons).filter((addon) => plainText(addon.name).includes(plainText(term)));
    return matches.length === 1 && addonPolicy(start).max >= 1 ? [matches[0]] : [];
  });
  const [observation, setObservation] = useState(() => (intent?.observation ?? draft?.observation ?? "").slice(0, 180));
  const [addonNotice, setAddonNotice] = useState("");
  const [showAllAddons, setShowAllAddons] = useState(false);
  // Combo: escolha única de como o "+" funciona (uma porção, ou uma em cada lanche).
  const [spread, setSpread] = useState<"one" | "each">("one");
  const [showIngredients, setShowIngredients] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);
  const productId=(modalData as Product|null)?.id;
  const product=products.find(item=>item.id===productId);
  const verified=source==="hybrid"&&!loading&&!error;
  const selectedAddons=useMemo(()=>selectedAddonDraft.map(item=>addons.find(a=>a.id===item.id)??item),[selectedAddonDraft,addons]);
  const staleSelection=selectedAddons.some(item=>!addons.some(a=>a.id===item.id&&a.disponivel===true));
  const addonsTotal = useMemo(() => selectedAddons.reduce((sum, addon) => sum + addon.price, 0), [selectedAddons]);
  // Guarda o que foi montado; depois de adicionar, o rascunho é apagado e não volta a ser gravado.
  const confirmed = useRef(false);
  useEffect(() => {
    if (!productId || confirmed.current) return;
    if (intent?.editCartId) return;
    saveProductDraft(owner, { id: productId, addonIds: selectedAddonDraft.map((item) => item.id), removed, observation, quantity });
  }, [owner, productId, selectedAddonDraft, removed, observation, quantity]);
  if(!product)return <ModalBase title="Produto" onClose={closeModal}><DflNotice tone="warning">{loading?"Consultando o cardápio atualizado…":"Não foi possível confirmar este produto no cardápio atual."}</DflNotice></ModalBase>;
  // Apenas pertencimento visual; não altera preço, composição ou carrinho.
  const featured = featuredCampaignProduct(campaign, product, products, new Set(activeCategories.map(c=>c.id)));

  const total = (product.price + addonsTotal) * quantity;
  const hasDiscount = typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && Number.isFinite(product.price) && product.price>=0 && product.oldPrice > product.price;
  const savings = hasDiscount ? product.oldPrice! - product.price : 0;
  const productAddons = availableAddonsForProduct(product, addons);
  const allowAddons = productAddons.length > 0;
  const limits=addonPolicy(product);
  // VIS-CX02 / addon-quantity v1: seletor de quantidade por adicional só com a flag ON e sem grupos.
  const quantityMode=clientAddonQuantityEnabled()&&!product.addonGroups?.length;
  const addOk=verified&&product.disponivel===true&&!staleSelection&&inspectProductSelections(product,selectedAddons.map(item=>item.id),{allowRepeat:quantityMode}).valid;
  const bundleItems = resolveBundleItems(product, products);
  const removable = product.bundleItems?.length ? [] : product.removableIngredients ?? [];
  const note = removalNote(removalLabels(removed, removable));
  // Combo: cada lanche guarda o que sai dele ("lanche:ingrediente"); o texto da cozinha nasce dessas escolhas.
  const units = product.bundleItems?.length ? comboUnits(product, products) : [];
  const unitChoices = units.map((unit) => ({ unit: unit.unit, removed: unit.removable.filter((item) => removed.includes(`${unit.unit}:${item.id}`)).map((item) => item.id) })).filter((choice) => choice.removed.length);
  // "lanche:+adicional": em qual lanche vai cada adicional já somado ao preço.
  const unitAdditions = units.map((unit) => ({ unit: unit.unit, added: removed.filter((key) => key.startsWith(`${unit.unit}:+`)).map((key) => key.slice(key.indexOf("+") + 1)).filter((id) => selectedAddons.some((addon) => addon.id === id)) })).filter((choice) => choice.added.length);
  const unitNote = describeUnitChoices(units, unitChoices, unitAdditions, selectedAddons);
  const placedCount = (keys: string[], id: string) => keys.filter((key) => key.endsWith(`:+${id}`)).length;
  const placeable = (id: string) => quantityMode ? units.filter((unit) => unitAccepts(unit, id)) : [];
  // Ao diminuir a quantidade, o lanche que sobrou sem porção perde a marcação (nunca fica atribuído o que não é cobrado).
  const trimPlaced = (id: string, keep: number) => setRemoved((current) => trimPlacedPortions(current, id, keep));
  const noteRoom = unitNote ? Math.max(0, Math.min(180, COMBO_NOTE_MAX - unitNote.length - 2)) : 180 - (note ? note.length + 2 : 0);
  // O que vai na linha do carrinho: retiradas escolhidas + recado digitado, no mesmo campo de sempre.
  const orderNote = [unitNote || note, observation.trim().slice(0, noteRoom)].filter(Boolean).join(". ").slice(0, unitNote ? COMBO_NOTE_MAX : 180);
  const unitHint = pricePerSandwich(product, new Map(products.map((item) => [item.id, item]))) ?? pricePerLitre(product);
  const removedLabels = removalLabels(removed, removable);
  const advice = verified ? modalAdvice({ product, addonNames: selectedAddons.map((item) => item.name), removed: removedLabels, observation, unitTotal: product.price + addonsTotal, quantity, products }) ?? drinkAdvice(product, products) : null;
  const restart = () => { setSelectedAddons([]); setRemoved([]); setObservation(""); setQuantity(1); setResumed(false); };
  const impliedItems = impliedNameItems(product, products);
  const extraDetails = [
    ...impliedItems.map(({ key, quantity, label }) => ({ key, quantity, label })),
    ...unlistedDetailsItems(product, products).filter(extra => !impliedItems.some(item => normalizeText(item.label) === normalizeText(extra.label) || normalizeText(extra.label).includes(normalizeText(item.label)) || normalizeText(item.label).includes(normalizeText(extra.label)))),
  ];
  const hasBundle = Boolean(product.bundleItems?.length && bundleItems.length > 0);
  // R235: a linha do pedido tem UMA selecao de adicionais por combo, nao por componente.
  const bundlePieceCount = hasBundle ? bundleItems.reduce((sum, item) => sum + item.quantity, 0) : 0;
  // Lanches que podem receber adicionais (bebida não recebe). Define o texto do atalho "Em todos".
  const bundleSandwiches = hasBundle ? bundleItems.reduce((sum, item) => sum + (item.product && item.product.category !== "bebidas" ? item.quantity : 0), 0) : 0;
  const hasDetails = Boolean(hasBundle || product.detailsItems?.length || product.includedExtras);
  const upsellProduct = product.upsellProductId
    ? products.find((candidate) => candidate.id === product.upsellProductId && candidate.disponivel !== false)
    : undefined;
  const hasExplicitUpsell = Boolean(upsellProduct && product.upsellUnitPrice != null && product.upsellUnitPrice >= 0 && product.upsellUnitPrice < upsellProduct.price);
  const upsellSaving = hasExplicitUpsell ? upsellProduct!.price - product.upsellUnitPrice! : 0;
  const upsellRemaining = hasExplicitUpsell && upsellProduct ? remainingUpsellUnits(cartItems, product.id, upsellProduct.id) : 0;

  const addAddonUnit = (addon: Addon) => {
    setAddonNotice("");
    if(selectedAddons.length>=limits.max){setAddonNotice(`Limite de ${limits.max} adicional(is) atingido.`);return;}
    setSelectedAddons(current=>[...current,addon]);
  };
  const removeAddonUnit = (addon: Addon) => {
    setAddonNotice(""); trimPlaced(addon.id, addonUnitCount(selectedAddons, addon.id) - 1);
    setSelectedAddons(current=>{const index=current.map(item=>item.id).lastIndexOf(addon.id);return index<0?current:current.filter((_,position)=>position!==index);});
  };
  // "Uma em cada lanche": o "+" completa uma rodada (nunca multiplica em silêncio: o preço da rodada aparece na linha).
  const applyAddonToAll = (addon: Addon, portions: number) => {
    setAddonNotice("");
    const need = portions - (addonUnitCount(selectedAddons, addon.id) % portions);
    if (need > limits.max - selectedAddons.length) { setAddonNotice(`Limite de ${limits.max} adicional(is) atingido.`); haptic("error"); return; }
    haptic("step");
    // "Nos lanches" grava qual lanche recebe cada porção: cozinha, pedido e confirmação mostram a mesma distribuição.
    const total = addonUnitCount(selectedAddons, addon.id) + need;
    setSelectedAddons(current => [...current, ...Array.from({ length: need }, () => addon)]);
    setRemoved(current => placeLoosePortions(units, current, addon.id, total));
  };
  const dropLoose = (addon: Addon, loose: number) => {
    setAddonNotice("");
    setSelectedAddons(current => { let drop = loose; return [...current].reverse().filter((item) => !(item.id === addon.id && drop-- > 0)).reverse(); });
  };
  const removeAddonRound = (addon: Addon, portions: number) => {
    const count = addonUnitCount(selectedAddons, addon.id);
    let drop = count % portions || Math.min(portions, count);
    setAddonNotice(""); trimPlaced(addon.id, count - drop);
    setSelectedAddons(current => { const next = [...current]; for (let index = next.length - 1; index >= 0 && drop > 0; index--) if (next[index].id === addon.id) { next.splice(index, 1); drop--; } return next; });
  };
  const toggleAddon = (addon: Addon) => {
    setAddonNotice("");
    if(selectedAddons.some(item=>item.id===addon.id)){
      setSelectedAddons(current=>current.filter(item=>item.id!==addon.id));return;
    }
    if(selectedAddons.length>=limits.max){setAddonNotice(`Limite de ${limits.max} adicional(is) atingido.`);return;}
    const currentGroup=product.addonGroups?.find(group=>group.addonIds.includes(addon.id));
    if(currentGroup&&selectedAddons.filter(item=>currentGroup.addonIds.includes(item.id)).length>=currentGroup.max){setAddonNotice(`${currentGroup.title}: máximo de ${plural(currentGroup.max, "escolha", "escolhas")}.`);return;}
    setSelectedAddons(current=>current.some(item=>item.id===addon.id)?current:[...current,addon]);
  };

  const placedText = (id: string, count: number) => {
    const spread = addonDistribution(unitAdditions, id, count, units.length);
    return !spread ? "" : spread.mode === "per_unit" ? `Vai ${spread.text}` : /^\d/.test(spread.text) ? `Vai ${spread.text}` : `Vai ${spread.text.startsWith("lanches") ? "nos" : "no"} ${spread.text}`;
  };
  const awaitingPlace = [...new Set(selectedAddons.map((addon) => addon.id))].some((id) => placeable(id).length > 0 && addonUnitCount(selectedAddons, id) > placedCount(removed, id));
  const handleUpsell = () => {
    if (!verified || !hasExplicitUpsell || !upsellProduct || product.upsellUnitPrice == null) return;
    if (!inspectProductSelections(upsellProduct,[]).valid) {
      setAddonNotice("O item Turbine exige personalização. Abra-o separadamente no cardápio.");return;
    }
    if (upsellRemaining <= 0) {
      setAddonNotice("Para usar este preço especial, adicione primeiro o produto principal à sacola.");
      haptic("step");
      return;
    }
    const allowedQuantity = Math.min(quantity, upsellRemaining);
    const before = useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0);
    addItem(upsellProduct, allowedQuantity, [], "", { upsellSourceId: product.id, unitPrice: product.upsellUnitPrice });
    const added=useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0)-before;
    if(added<=0){showCartToast({title:"Limite da sacola atingido",kind:"warning"});return;}
    haptic("add");
    showCartToast({ title: `${upsellProduct.name} adicionado`, message: `${added} ${added===1?"unidade":"unidades"} com preço especial de ${money(product.upsellUnitPrice)}.`, kind: "add" });
  };

  const handleAdd = () => {
    if (quantity > 30) { setAddonNotice("Limite de 30 unidades por produto."); return; }
    if (awaitingPlace) { setAddonNotice("Diga em qual lanche vai cada adicional."); haptic("error"); return; }
    if(!verified||staleSelection){setAddonNotice("Confira a versão atual do cardápio e os adicionais antes de adicionar.");return;}
    if(!addOk){setAddonNotice(inspectProductSelections(product,selectedAddons.map(item=>item.id),{allowRepeat:quantityMode}).reason||addonPolicyHint(product));haptic("error");return;}
    const before = useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0);
    const editing = intent?.editCartId ? useCartStore.getState().items.findIndex((item) => item.cartId === intent.editCartId) : -1;
    const original = editing >= 0 ? useCartStore.getState().items[editing] : null;
    if (original) removeItem(original.cartId);
    const without = useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0);
    if (unitNote.length > COMBO_NOTE_MAX) { setAddonNotice("São escolhas demais para um combo só. Separe em dois itens."); haptic("error"); return; }
    addItem(product, quantity, selectedAddons, orderNote, { ...(unitChoices.length ? { unitRemovals: unitChoices } : {}), ...(unitAdditions.length ? { unitAdditions } : {}) });
    const added = useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0)-(original ? without : before);
    if (original) {
      if (added <= 0) { restoreItem(original); showCartToast({ title: "Não deu para alterar", message: "Seu item continua como estava.", kind: "warning" }); return; }
      // A linha volta para o mesmo lugar da sacola.
      const lines = [...useCartStore.getState().items];
      if (lines.length > editing && !lines.slice(0, -1).some((item) => item.cartId === original.cartId)) { const [last] = lines.splice(-1, 1); lines.splice(editing, 0, last); replaceItems(lines); }
      confirmed.current = true;
      haptic("add");
      showCartToast({ title: `${product.name} atualizado`, message: "Sua sacola já está com a mudança.", kind: "add" });
      openModal("cart");
      return;
    }
    if(added<=0){showCartToast({ title: "Limite da sacola atingido", message:"Confira a quantidade deste item.",kind:"warning"});return;}
    haptic("add");
    confirmed.current = true;
    clearProductDraft(owner, product.id);
    showCartToast({ title: `${product.name} adicionado`, message: added > 1 ? `${added} unidades adicionadas à sacola.` : "1 unidade adicionada à sacola.", kind: "add", actionLabel: "Ver sacola", onAction: () => openModal("cart") });
    // R55: adicionar um item nao interrompe a compra com login.
    // Google continua opcional no carrinho e em Meus Pedidos.
    closeModal();
  };

  return (
    <ModalBase title={product.bundleItems?.length ? "Personalize seu combo" : "Personalize seu pedido"} onClose={closeModal} compactTitle tone="light">
      <div className={styles.wrap}>
        {!verified&&<DflNotice tone="warning">Últimos dados disponíveis; valores e disponibilidade ainda não confirmados.</DflNotice>}
        {product.pausedComponents?.length ? <DflNotice tone="warning">Este combo não está disponível agora, {pausedReason(product)}. Você pode escolher outro combo ou pedir os itens separados no cardápio.</DflNotice> : null}
        {staleSelection&&<DflNotice tone="warning">Há adicional não confirmado. <button type="button" onClick={()=>setSelectedAddons(current=>current.filter(item=>addons.some(a=>a.id===item.id&&a.disponivel===true)))}>Retirar adicionais indisponíveis</button></DflNotice>}
        <div className={styles.product} data-compact={hasBundle}>
          <div className={styles.productMedia}><CatalogThumb product={product} alt={product.name} sizes="(max-width: 560px) 100vw, 520px" priority quality={72} /></div>
          <div className={styles.productIdentity}>
            {featured && <span className={styles.campaignBadge} aria-label={`Campanha ${featured.label}${featured.percent>0?` com ${featured.percent}% de desconto`:""}`}>
              <i>{featured.label}</i>{featured.percent>0&&<b>-{featured.percent}%</b>}
            </span>}
            <div className={styles.productTitle}><h3>{product.name}</h3>{hasDiscount && <s>{money(product.oldPrice!)}</s>}</div>
            <div className={styles.productPrice}><strong>{money(product.price)}</strong>{hasDiscount && <small className={styles.savings}>Economize {money(savings)}</small>}</div>
            {(bundlePieceCount > 0 || unitHint) && <p className={styles.unitHint}>{[bundleSandwiches > 1 ? `${bundleSandwiches} lanches` : "", unitHint].filter(Boolean).join(" · ")}</p>}
            <div className={styles.productLinks}>
              {hasDetails && <button type="button" className={styles.cx17IngredientsToggle} aria-expanded={showIngredients} aria-controls="cx17-ingredients" onClick={() => setShowIngredients((current) => !current)}>{hasBundle ? "Ver composição" : "Ver ingredientes"}<ChevronDown size={15} aria-hidden="true" data-open={showIngredients} /></button>}
              <Link className={styles.fullPageLink} href={productHref(product)} onClick={closeModal}><SquareArrowOutUpRight size={14} aria-hidden="true" /><span>Ver página do produto</span></Link>
            </div>
          </div>
        </div>

        {resumed && <p className={styles.resumed} role="status">{restored?.dropped ? "Voltamos com suas escolhas. Algum item saiu do cardápio e ficou de fora." : "Voltamos com suas escolhas."}<button type="button" onClick={restart}>Começar do zero</button></p>}

        {removable.length > 0 && <section className={styles.section}>
          <div className={styles.sectionTitle}><div><strong>Do seu jeito</strong><span>Sem mudar o preço</span></div></div>
          {/* Pranchas CX24/O3: lista curta; o que foi escolhido continua visível com a lista recolhida. */}
          <RemovalList rows={removable.map((item) => {
            const count = removedPortions(removed, item);
            return { id: item.id, label: item.label, name: ingredientName(item.label).replace(/^sem /i, "").replace(/^./, (c) => c.toLocaleUpperCase("pt-BR")), pressed: count > 0,
              status: item.portions ? (count ? `${count} de ${item.portions} fatias retiradas` : `${item.portions} fatias na composição`) : count ? "Retirado" : "Mantido",
              portions: item.portions ? { count, total: item.portions, set: (next: number) => setRemoved((current) => withRemovedPortions(current, item, next)) } : undefined,
              onToggle: () => setRemoved((current) => withRemovedPortions(current, item, count ? 0 : item.portions ?? 1)) };
          })} />
        </section>}

        {hasDetails && showIngredients && <section id="cx17-ingredients" className={hasBundle ? styles.composition : styles.ingredients}>
          <div className={styles.compositionHead}><span>{hasBundle ? "Por dentro do combo" : "Ingredientes"}</span><strong>{product.detailsTitle || `O que vem no ${product.name}?`}</strong></div>
          {hasBundle ? <div className={styles.bundleList}>{bundleItems.map((item) =>
            <details className={styles.bundleItem} key={item.key}>
              <summary><span className={styles.bundleQty}>{item.quantity}×</span><span className={styles.bundleName}>{item.product?.name || item.label}</span>{item.note && <span className={styles.bundleNote}>{item.note}</span>}{item.product?.detailsItems?.length ? <b>›</b> : null}</summary>
              {item.product?.detailsItems?.length ? <div className={styles.bundleInside}><small>{item.product.detailsTitle || `O que vem no ${item.product.name}?`}</small><div className={styles.detailChips}>{uniqueDetails(item.product.detailsItems).map((detail) => <span key={detail}>{detail}</span>)}</div>{item.product.includedExtras && <p><b>Acompanha:</b> {item.product.includedExtras}</p>}</div> : null}
            </details>)}{extraDetails.map((extra) => <details className={styles.bundleItem} key={extra.key} data-testid="bundle-extra"><summary><span className={styles.bundleQty}>{extra.quantity}×</span><span className={styles.bundleName}>{extra.label}</span></summary></details>)}</div>
          : product.detailsItems?.length ? <div className={styles.detailChips}>{uniqueDetails(product.detailsItems).map((item) => <span key={item}>{item}</span>)}</div> : null}
          {product.includedExtras && !hasBundle && <p><b>Acompanha:</b> {product.includedExtras}</p>}
        </section>}

        {hasExplicitUpsell && upsellProduct && product.upsellUnitPrice != null && (
          <section className={styles.comboUpsell}>
            <div className={styles.comboUpsellCopy}>
              <span>Turbine seu pedido</span><strong>+ {upsellProduct.name} com preço especial</strong>
              <p>{upsellRemaining > 0 ? `${plural(upsellRemaining, "unidade disponível", "unidades disponíveis")} com este preço especial na sua sacola.` : `O preço especial vale para quem leva ${product.name}.`}</p>
              <div><s>{money(upsellProduct.price)}</s><b>{money(product.upsellUnitPrice)}</b><em>Economize {money(upsellSaving)}</em></div>
            </div>
            {upsellRemaining > 0 ? <DflButton variant="primary" surface="light" onClick={handleUpsell}>Adicionar oferta +</DflButton> : <span className={styles.comboUpsellLocked} role="status">Libera depois de adicionar este combo</span>}
          </section>
        )}

        {allowAddons && (
          <section className={styles.section}>
            <div className={styles.sectionTitle}><div><strong>{hasBundle ? "Deixe do seu jeito" : "Deixe ainda mais gostoso"}</strong><span>{hasBundle && limits.min === 0 ? "Adicionais do combo, opcionais" : addonPolicyHint(product)}</span></div><b className={styles.cx02Count} aria-live="polite">{selectedAddons.length===0?(limits.max<20?`até ${limits.max}`:""):limits.max<20?`${selectedAddons.length} de ${limits.max}`:`${selectedAddons.length} ${selectedAddons.length===1?"adicionado":"adicionados"}`}</b></div>
            {quantityMode && hasBundle && bundleSandwiches > 1 && !product.addonGroups?.length && <div className={styles.scope}>
              {/* Prancha ER04: o escopo é dito uma vez, aqui; as linhas só mostram nome, preço e quantidade. */}
              <DflSegmented label="Como colocar os adicionais" value={spread} onChange={setSpread} options={[
                { value: "one", title: "Por porção" },
                { value: "each", title: `Nos ${bundleSandwiches} lanches` },
              ]} />
              <BaoNote tone="light">{spread === "each" ? "Cada toque coloca uma porção em cada lanche." : "Cada toque coloca uma porção: diga logo abaixo em qual lanche ela vai."} Para retirar ingredientes, use “Personalizar cada lanche”.</BaoNote>
            </div>}
            <div className={styles.addons}>
              {product.addonGroups?.length ? <AddonGroupsChoices groups={product.addonGroups} addons={productAddons} selected={selectedAddons.map(item=>item.id)} onToggle={toggleAddon}/> : productAddons.filter((addon, index) => limits.min > 0 || showAllAddons || index < 4 || selectedAddons.some(item => item.id === addon.id)).map((addon) => {
                const selected = selectedAddons.some((item) => item.id === addon.id);
                if (quantityMode) {
                  const count = addonUnitCount(selectedAddons, addon.id);
                  const portions = hasBundle ? eligiblePortions(addon, bundleItems, addons) : 1;
                  const canApplyAll = portions > 1;
                  const each = canApplyAll && spread === "each";
                  // No escopo "todos", o número é quantas porções cada lanche leva; o que sobrar aparece na linha.
                  const shown = each ? Math.floor(count / portions) : count;
                  const loose = each ? count % portions : 0;
                  return <div key={addon.id} className={selected ? styles.addonSelected : styles.addon} data-addon-quantity="true" data-count={count} data-bundle={canApplyAll}>
                    <span className={styles.addonName}>{addon.name}<small className={styles.cx02UnitPrice}>{each ? `+ ${money(addon.price * portions)} nos ${portions}` : `+ ${money(addon.price)}${hasBundle ? "" : " / un."}`}</small>
                      {count > 0 && canApplyAll && !loose && each && <span className={styles.addonCoverage}>{count} porções · + {money(addon.price * count)}</span>}
                    </span>
                    <DflQuantity value={<b aria-live="polite" aria-label={each ? `${shown} ${shown === 1 ? "porção" : "porções"} de ${addon.name} em cada lanche` : `${count} ${count === 1 ? "unidade" : "unidades"} de ${addon.name}`}>{shown}</b>}
                      less={{ label: loose ? `Retirar ${loose === 1 ? "a porção avulsa" : "as porções avulsas"} de ${addon.name}` : each ? `Tirar uma porção de ${addon.name} de cada lanche` : `Remover uma unidade de ${addon.name}`, disabled: count === 0, onClick: () => each ? removeAddonRound(addon, portions) : removeAddonUnit(addon) }}
                      more={{ label: each ? `Colocar uma porção de ${addon.name} em todos os ${portions} lanches` : `Adicionar uma unidade de ${addon.name}`, disabled: selectedAddons.length >= limits.max, onClick: () => each ? applyAddonToAll(addon, portions) : addAddonUnit(addon) }} />
                    {count > 0 && placeable(addon.id).length > 0 && (() => {
                      /* Toda porção do combo diz em qual lanche vai: resolvido aqui, na escolha, e não por quem prepara. */
                      const spots = placeable(addon.id), loose = count - placedCount(removed, addon.id);
                      const round = portions > 1 ? (portions - (count % portions)) % portions : 0;
                      if (loose <= 0) return <div className={styles.placement} data-placement="done">
                        <span>{placedText(addon.id, count)}</span>
                        {spots.length > 1 && <button type="button" onClick={() => setRemoved((current) => current.filter((key) => !key.endsWith(`:+${addon.id}`)))}>Mudar</button>}
                      </div>;
                      return <div className={styles.loosePortions} role="group" aria-label={`Onde vai ${addon.name}`} data-loose={loose}>
                        <span><strong>{loose === 1 ? "1 porção: em qual lanche vai?" : `${loose} porções: em quais lanches vão?`}</strong><small>Já na conta: + {money(addon.price * loose)}</small></span>
                        <div className={styles.spots}>{spots.map((unit) => <button type="button" key={unit.unit} aria-label={`Colocar no lanche ${unit.unit} (${unit.name})`} onClick={() => { haptic("step"); setRemoved((current) => [...current, `${unit.unit}:+${addon.id}`]); }}>Lanche {unit.unit}{spots.some((other) => other.name !== unit.name) ? <small>{unit.name}</small> : null}</button>)}</div>
                        {round > 0
                          ? <button type="button" disabled={selectedAddons.length + round > limits.max} onClick={() => applyAddonToAll(addon, portions)}>Completar os {portions}</button>
                          : spots.length > 1 && <button type="button" onClick={() => setRemoved((current) => placeLoosePortions(units, current, addon.id, count))}>Distribuir por igual</button>}
                        <button type="button" onClick={() => dropLoose(addon, loose)}>Retirar</button>
                      </div>;
                    })()}
                  </div>;
                }
                return <button type="button" key={addon.id} className={selected ? styles.addonSelected : styles.addon} aria-pressed={selected} onClick={() => toggleAddon(addon)}><span className={styles.addonName}>{addon.name}<small className={styles.cx02UnitPrice}>+ {money(addon.price)} / un.</small></span><span className={styles.cx17Toggle} aria-hidden="true">{selected ? <Check size={18} strokeWidth={2.6} /> : <Plus size={18} strokeWidth={2.4} />}</span></button>;
              })}
            </div>
            {!product.addonGroups?.length && limits.min === 0 && productAddons.length > 4 && (
              <button type="button" className={styles.r63MoreAddons} aria-expanded={showAllAddons} onClick={() => setShowAllAddons(current => !current)}>
                {showAllAddons ? "Mostrar menos adicionais" : `Ver todos os ${productAddons.length} adicionais`}
              </button>
            )}
            {selectedAddons.length > 0 && <details className={styles.summary}>
              <summary><span><strong>Adicionais escolhidos</strong><small>{selectedAddons.length} {selectedAddons.length === 1 ? "porção" : "porções"}</small></span><b>+ {money(addonsTotal)}</b><ChevronDown size={18} aria-hidden="true" /></summary>
              <dl className={styles.cx02Breakdown} aria-label="Resumo do valor">
                {groupAddonUnits(selectedAddons).map((row) => <div key={row.id} data-row="addon"><dt>{row.quantity}× {row.name}</dt><dd>{money(row.price * row.quantity)}</dd></div>)}
                <div><dt>{hasBundle ? "Combo" : "Lanche"}</dt><dd>{money(product.price)}</dd></div>
                <div><dt>Adicionais</dt><dd>{money(addonsTotal)}</dd></div>
                <div data-total="true"><dt>Total {hasBundle ? "por combo" : "por unidade"}</dt><dd>{money(product.price + addonsTotal)}</dd></div>
              </dl>
            </details>}
            {selectedAddons.length > 0 && quantity > 1 && <p className={styles.pcReplicate} role="note">Cada um dos {quantity} {hasBundle ? "combos" : "itens"} leva estes mesmos adicionais. Para escolhas diferentes, adicione separadamente.</p>}
          </section>
        )}

        {units.length > 0 && (units.some((unit) => unit.removable.length) || (quantityMode && allowAddons)) && <ComboRemovals units={units} removed={removed} onChange={setRemoved} combos={quantity} extras={quantityMode && !product.addonGroups?.length ? {
          full: selectedAddons.length >= limits.max,
          options: (unit) => productAddons.filter((addon) => unitAccepts(unit, addon.id)).map((addon) => ({ id: addon.id, name: addon.name, price: money(addon.price), loose: addonUnitCount(selectedAddons, addon.id) > placedCount(removed, addon.id) })),
          onPlace: (unit, id) => { const addon = productAddons.find((item) => item.id === id); if (!addon) return; if (addonUnitCount(selectedAddons, id) <= placedCount(removed, id)) addAddonUnit(addon); else haptic("step"); setRemoved((current) => [...current, `${unit}:+${id}`]); },
          onTake: (unit, id) => { const addon = productAddons.find((item) => item.id === id); if (!addon) return; const here = placedCount(removed.filter((key) => key.startsWith(`${unit}:`)), id); setRemoved((current) => current.filter((key) => key !== `${unit}:+${id}`)); setSelectedAddons((current) => { let drop = here; return [...current].reverse().filter((item) => !(item.id === id && drop-- > 0)).reverse(); }); },
        } : undefined} />}

        {hasBundle && <aside className={styles.r235BundleScope} role="note" aria-label="Como funciona a personalização do combo">
          <details className={styles.cx17ScopeMore}>
            <summary>Como funcionam os adicionais</summary>
            <span>Cada adicional é uma porção, no preço mostrado. Nada é multiplicado sem você ver o contador.</span>
            <span>Remoções não descontam automaticamente do preço. Outra mudança vai na observação e a equipe confere.</span>
          </details>
        </aside>}

        <section className={styles.section}>
          <details className={styles.pcObs} open={obsOpen || observation.length > 0} onToggle={(event) => setObsOpen((event.currentTarget as HTMLDetailsElement).open)}>
            <summary><strong>Observação</strong><span>{observation.trim() ? "Com recado para a cozinha" : "Opcional"}</span></summary>
            <label className={styles.observation}>
              <span>{hasBundle ? "Informe quais lanches e quantos precisam de alterações; a equipe deverá conferir." : "Ex.: sem cebola, molho separado..."}</span>
              <textarea value={observation} onChange={(event) => setObservation(event.target.value)} maxLength={noteRoom} placeholder="Algum detalhe para a cozinha?" />
              <small>{observation.length}/{noteRoom}</small>
            </label>
          </details>
        </section>

        <CartToast placement="product-details"/>
        {addonNotice && <DflNotice tone="warning">{addonNotice}</DflNotice>}
        {!addOk && !addonNotice && <div className={styles.addonHintV86} role="status">{inspectProductSelections(product,selectedAddons.map(item=>item.id),{allowRepeat:quantityMode}).reason||addonPolicyHint(product)}</div>}
        <div className={styles.bottom}>
        {advice && <aside className={styles.advice} role="status">
          <span>{advice.text}</span>
          <button type="button" onClick={() => openModal("product-details", advice.product, advice.carry)}>{advice.action}</button>
        </aside>}
          <div className={styles.r235PriceContext} role="status" aria-live="polite">
            <span>{quantity === 1 ? "Total do pedido" : `${quantity} ${hasBundle ? "combos" : "unidades"} · ${money(product.price + addonsTotal)} cada`}</span>
            <strong>{money(total)}</strong>
          </div>
          <DflQuantity label="Quantidade de unidades" value={<span aria-live="polite">{quantity}</span>} less={{ label: "Diminuir quantidade", disabled: quantity <= 1, onClick: () => setQuantity((q) => Math.max(1, q - 1)) }} more={{ label: "Aumentar quantidade", disabled: quantity >= 30, onClick: () => setQuantity((q) => Math.min(30, q + 1)) }} />
          <DflButton variant="primary" surface="light" type="button" className={styles.confirm} data-dfl-theme-primary="true" onClick={handleAdd} disabled={!addOk || awaitingPlace}>{awaitingPlace ? "Falta dizer em qual lanche vai" : intent?.editCartId ? "Salvar alteração" : <><ShoppingBag size={18} aria-hidden="true" />Adicionar à sacola</>}</DflButton>
        </div>
      </div>
    </ModalBase>
  );
}

// DFL-R30-UPSELL-GUARD
