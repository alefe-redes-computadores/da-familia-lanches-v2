"use client";
import { BrandMark } from "@/components/ui/BrandMark";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { removalKeys, removalLabels } from "@/lib/catalogRemovableIngredients";
import { displayComposition } from "@/lib/catalogComposition";
import { clientAddonQuantityEnabled, describeAddonUnits } from "@/lib/addonQuantity";
import { clientLines } from "@/lib/orderComposition";
import { availableAddonsForProduct } from "@/lib/catalog";
import { removalNote } from "@/lib/baoAdvisor";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useMemo, useState } from "react";
import { PlatformPickupNotice } from "@/components/ui/PlatformPickupNotice";
import { refreshShopStatus, useShopStatus } from "@/hooks/useShopStatus";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";
import { ModalBase } from "./ModalBase";
import { CartToast } from "./CartToast";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { cartSaveFailed, useCartStore } from "@/store/cart.store";
import { BaoNote } from "@/components/ui/BaoNote";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useCatalog } from "@/hooks/useCatalog";
import { CartRewardLine } from "@/components/ui/CartRewardLine";
import { readRecentProductIds } from "@/lib/recentProductViews";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { remainingUpsellUnits } from "@/lib/upsellEntitlement";
import { canRestoreClearedCart } from "@/lib/cartRestoreSafety";
import { Trash2, ShoppingBag, X, ChevronRight } from "lucide-react";
import {confirmedCartSavings} from "@/lib/cartCommercialEvidence";
import {GoogleMark} from "@/components/auth/GoogleMark";
import styles from "./CartModal.module.css";
import { haptic } from "@/lib/haptics";
import { CartPromotionInsight } from "@/components/ui/CartPromotionInsight";
import { selectSmartCartSuggestions } from "@/lib/smartCart";
import { getConfirmedCommercialSettings, type CommercialSettings } from "@/lib/commercialSettings";
import { readCheckoutDraft } from "@/lib/checkoutDraft";
import { reconcileCartCatalog,confirmedCartSubtotal,cartCatalogSignature } from "@/lib/cartCatalogReconciliation";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { addonPolicyHint } from "@/lib/catalogAddonPolicy";
import { inspectProductSelections } from "@/lib/catalogModifierGroups";
import { comboUnits, describeUnitChoices } from "@/lib/comboRemovals";
import { inspectLegacyCartForUnitDraft } from "@/lib/comboUnitCartDraft";
import { DflNotice } from "@/components/ui/DflNotice";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const money = (value: number) => BRL.format(value);


export function CartModal() {
  const { closeModal, openModal, showCartToast } = useUIStore();
  const currentUser = useAuthStore((state) => state.currentUser);
  const authLoading = useAuthStore(state=>state.loading);
  const scope = authLoading ? null : currentUser?.uid ? `account:${currentUser.uid}` : "guest";
  const [draftContext,setDraftContext]=useState<{scope:string;mode:"pickup"|"delivery";district:string}|null>(null);
  useEffect(()=>{if(!scope)return;const draft=readCheckoutDraft(currentUser?.uid??null);setDraftContext(draft?{scope,mode:draft.deliveryMode,district:draft.bairro}:null);},[scope,currentUser?.uid]);
  const shopStatus=useShopStatus();
  useEffect(()=>{void refreshShopStatus();},[]);
  const [checkingOperation,setCheckingOperation]=useState(false);
  const orderStats = useCustomerOrderStats();
  const { products, allAddons, loading: catalogLoading, error: catalogError, source: catalogSource, refreshing:catalogRefreshing, reload:reloadCatalog } = useCatalog({ sellable: true });
  const { items, increaseQtd, decreaseQtd, removeItem, restoreItem, clearCart, replaceItems, getCartTotal } = useCartStore();
  // R239: dados experimentais no storage não podem perder escolhas no checkout v1.
  const comboDraftSafety = inspectLegacyCartForUnitDraft(items);
  const [clearArmed, setClearArmed] = useState(false);
  // R30: segunda confirmacao expira; nao fica armada indefinidamente.
  useEffect(() => {
    if (!clearArmed) return;
    const timer = window.setTimeout(() => setClearArmed(false), 8000);
    return () => window.clearTimeout(timer);
  }, [clearArmed]);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [commercial, setCommercial] = useState<CommercialSettings|null>(null);
  // R29: indice local memoizado, sem novas leituras de banco.
  const catalogIndex = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  // Sacola vazia: retoma o que a pessoa acabou de ver, sem sugerir nada que ela não abriu.
  const [recentIds] = useState(() => readRecentProductIds());
  const seen = recentIds.flatMap((id) => { const product = catalogIndex.get(id); return product && product.disponivel !== false ? [product] : []; }).slice(0, 2);
  const [loginIntentAlreadyShown, setLoginIntentAlreadyShown] = useState(false);
  useEffect(() => { try{setLoginIntentAlreadyShown(window.sessionStorage.getItem("dfl_login_intent_shown") === "1");}catch{/* session storage is optional */} }, []);
  useEffect(() => { let alive=true;void getConfirmedCommercialSettings().then(value=>{if(alive)setCommercial(value)}).catch(()=>{});return()=>{alive=false}; }, []);
  // V85 R4: preparo puro, sem alterar o carrinho ao abrir o modal.
  // A atualizacao so acontece apos o cliente conferir e confirmar.
  const reconciliation = useMemo(() => {
    // Fallback em falha da API NAO pode sobrescrever preco ou disponibilidade
    // do carrinho persistido. O servidor valida novamente no fechamento.
    if (catalogLoading || !items.length || catalogError || catalogSource !== "hybrid") return null;
    return reconcileCartCatalog(items,catalogIndex,allAddons);
  }, [allAddons, catalogLoading, catalogError, catalogSource, items, products, catalogIndex]);
  const nextSubtotal = reconciliation ? reconciliation.next.reduce((sum,item)=>sum+item.price*item.quantity,0) : 0;
  // Diferença só de cadastro (texto, ordem, campo novo): atualiza sozinho, sem pedir confirmação.
  useEffect(() => {
    if (!reconciliation || reconciliation.material) return;
    if (cartCatalogSignature(useCartStore.getState().items) === reconciliation.originalSignature) replaceItems(reconciliation.next);
  }, [reconciliation, replaceItems]);
  const invalidSelections = useMemo(()=>items.flatMap(item=>{
    const product=catalogIndex.get(item.id);
    if(!product)return [];
    const review=inspectProductSelections(product,(item.selectedAddons??[]).map(a=>a.id),{allowRepeat:clientAddonQuantityEnabled()});
    return !review.valid ? [{name:item.name,hint:review.reason||addonPolicyHint(product)}] : [];
  }),[items,products,catalogIndex]);
  const total = getCartTotal();
  const context=draftContext?.scope===scope?draftContext:null;
  const catalogConfirmed=!catalogLoading&&!catalogError&&catalogSource==="hybrid";
  const confirmedSubtotal=useMemo(()=>confirmedCartSubtotal(items,products,allAddons,catalogConfirmed,clientAddonQuantityEnabled()),[items,products,allAddons,catalogConfirmed]);
  const benefit=projectDeliveryBenefit(confirmedSubtotal===null?null:commercial,confirmedSubtotal??0,{mode:shopStatus.mode==="platforms_pickup_only"||context?.mode==="pickup"?"pickup":"delivery",district:context?.district??"",quoteConfirmed:false,estimate:true});
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const productSavings=useMemo(()=>confirmedCartSavings(items,catalogIndex,catalogConfirmed&&!reconciliation),[items,catalogIndex,catalogConfirmed,reconciliation]);
  const suggestions=useMemo(()=>catalogConfirmed&&!reconciliation?selectSmartCartSuggestions(items,products,3):[],[items,products,catalogConfirmed,reconciliation]);

  const handleRemoveItem = (cartId: string) => {
    const removed = items.find((item) => item.cartId === cartId);
    if (!removed) return;
    removeItem(cartId); haptic("remove");
    showCartToast({ title: `${removed.name} removido`, message: "Mudou de ideia? Dá para colocar exatamente como estava.", kind: "remove", actionLabel: "Desfazer", onAction: () => { restoreItem(removed); haptic("restore"); showCartToast({ title: `${removed.name} restaurado`, kind: "restore" }); } });
  };
  // Alterar adicionais, retiradas e recado sem apagar e montar de novo.
  const editableProduct = (item: (typeof items)[number]) => {
    const product = catalogIndex.get(item.id);
    if (!product || product.disponivel === false || item.upsellSourceId || !catalogConfirmed) return null;
    return item.selectedAddons?.length || item.observation || product.removableIngredients?.length || availableAddonsForProduct(product, allAddons).length ? product : null;
  };
  const handleEditItem = (item: (typeof items)[number]) => {
    const product = editableProduct(item);
    if (!product) return;
    let observation = item.observation ?? "";
    const removable = product.bundleItems?.length ? [] : product.removableIngredients ?? [];
    const head = observation.split(". ")[0];
    const keys = head.startsWith("Sem ") ? removalKeys(head.slice(4).split(", "), removable) : [];
    const removed = removalLabels(keys, removable);
    if (removed.length && head === removalNote(removed)) observation = observation.slice(head.length).replace(/^\. /, "");
    const unitText = item.unitRemovals?.length || item.unitAdditions?.length ? describeUnitChoices(comboUnits(product, products), item.unitRemovals ?? [], item.unitAdditions, item.selectedAddons) : "";
    if (unitText && observation.startsWith(unitText)) observation = observation.slice(unitText.length).replace(/^\. /, "");
    const unitKeys = [...(item.unitRemovals ?? []).flatMap((choice) => choice.removed.map((id) => `${choice.unit}:${id}`)), ...(item.unitAdditions ?? []).flatMap((choice) => choice.added.map((id) => `${choice.unit}:+${id}`))];
    openModal("product-details", product, { editCartId: item.cartId, addonIds: (item.selectedAddons ?? []).map((addon) => addon.id), quantity: item.quantity, removed: observation === item.observation ? [] : removed, observation, ...(product.bundleItems?.length ? { unitKeys } : keys.length && observation !== item.observation ? { unitKeys: keys } : {}) });
  };
  const handleDecreaseItem = (cartId: string) => { const item = items.find((current) => current.cartId === cartId); if (!item) return; if (item.quantity <= 1) return handleRemoveItem(cartId); decreaseQtd(cartId); haptic("step"); };
  const handleIncreaseItem = (cartId: string) => {
    const item=items.find(current=>current.cartId===cartId);
    if(!item) return;
    if(item.quantity >= 30){
      showCartToast({title:"Limite de unidades",message:"Cada produto permite até 30 unidades por linha.",kind:"warning"});
      haptic("step"); return;
    }
    if(item.upsellSourceId){
      if(remainingUpsellUnits(items, item.upsellSourceId, item.id)<=0){
        showCartToast({title:"Limite da oferta atingido",message:"Cada unidade do produto principal libera uma unidade neste preço especial.",kind:"warning"});
        haptic("step"); return;
      }
    }
    increaseQtd(cartId); haptic("step");
  };
  const handleClearCart = () => {
    if (!clearArmed) { setClearArmed(true); haptic("step"); return; }
    const snapshot = useCartStore.getState().items.map((item) => ({
      ...item, selectedAddons: (item.selectedAddons ?? []).map((addon) => ({ ...addon })),
    }));
    setClearArmed(false);
    if (!snapshot.length) return;
    clearCart(); haptic("remove");
    showCartToast({
      title: "Sacola esvaziada",
      message: "Mudou de ideia? Restaure os itens antes que o aviso desapareça.",
      kind: "remove", actionLabel: "Desfazer",
      onAction: () => {
        const state = useCartStore.getState();
        if (!canRestoreClearedCart(state.items, snapshot)) {
          showCartToast({ title: "Sua sacola já mudou", message: "Não restauramos a lista antiga para preservar os itens atuais.", kind: "warning" });
          return;
        }
        state.replaceItems(snapshot);
        haptic("restore");
        showCartToast({ title: "Sacola restaurada", message: "Confira os itens e preços antes de finalizar.", kind: "restore" });
      },
    });
  };

  const handleSmartSuggestion = (suggestion: (typeof suggestions)[number]) => {
    if(suggestion.kind==="upsell" && suggestion.upsellSourceId && suggestion.explicitUnitPrice!=null){
      if(!inspectProductSelections(suggestion.product,[]).valid){
        openModal("product-details",suggestion.product);
        setCatalogNotice("Este item exige escolha de adicionais. Personalize antes de incluir.");return;
      }
      if(remainingUpsellUnits(items, suggestion.upsellSourceId, suggestion.product.id)<=0){showCartToast({title:"Oferta já aproveitada",message:"A quantidade promocional acompanha a quantidade do combo.",kind:"warning"});return;}
      const before=useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0);
      useCartStore.getState().addItem(suggestion.product,1,[],"",{upsellSourceId:suggestion.upsellSourceId,unitPrice:suggestion.explicitUnitPrice});
      if(useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0)<=before){showCartToast({title:"Limite da sacola atingido",kind:"warning"});return;}
      haptic("add"); showCartToast({title:suggestion.product.name+" adicionado",message:"Preço especial de "+money(suggestion.explicitUnitPrice)+" aplicado.",kind:"add"}); return;
    }
    haptic("step");
    openModal("product-details",suggestion.product);
  };

  const applyCatalogReview = () => {
    if (!reconciliation) return;
    // Mudancas feitas no carrinho durante a revisao nunca sao sobrescritas.
    const current = useCartStore.getState().items;
    if (cartCatalogSignature(current) !== reconciliation.originalSignature) {
      setCatalogNotice("Sua sacola mudou. Confira os itens antes de atualizar.");
      return;
    }
    replaceItems(reconciliation.next);
    haptic("step");
    setCatalogNotice(reconciliation.removedNames.length
      ? "Pedido atualizado após sua confirmação. Itens indisponíveis ou ofertas sem vínculo foram removidos."
      : "Preços e adicionais atualizados após sua confirmação.");
  };
  const handleFinish = async () => {
    if(checkingOperation)return;
    if(!catalogConfirmed){setCatalogNotice("Atualize o cardápio para confirmar os preços e a disponibilidade. Sua sacola está salva.");return;}
    if (!comboDraftSafety.safe) { setCatalogNotice("Há uma personalização de combo ainda não disponível para compra. Remova esse item experimental e adicione o produto novamente pelo cardápio."); return; }
    if (reconciliation) { setCatalogNotice("Confira e confirme as mudanças da sacola antes de finalizar."); return; }
    if (catalogSource==="hybrid" && invalidSelections.length){setCatalogNotice(`Revise os adicionais de ${invalidSelections[0].name}: ${invalidSelections[0].hint}. Remova o item e adicione novamente com as opções corretas.`);return;}
    setCheckingOperation(true);
    try {
      const {status,testAccess}=await getCheckoutStoreAccess(currentUser?.email,true);
      if(status.mode==="test_open"&&!testAccess){setCatalogNotice("Estamos em manutenção. Pedidos e agendamentos indisponíveis; sua sacola está salva.");return;}
      openModal("checkout");
    } catch {setCatalogNotice("Não foi possível confirmar o funcionamento da loja. Tente novamente.");}
    finally {setCheckingOperation(false);}
  };

  return (
    <ModalBase title={`Sua sacola${itemCount ? ` · ${itemCount} ${itemCount === 1 ? "item" : "itens"}` : ""}`} onClose={closeModal} tone="light">
      <div className={styles.body}>
        <CartToast placement="cart"/>
        {shopStatus.mode==="platforms_pickup_only"&&<PlatformPickupNotice compact initiallyCollapsed/>}
        {shopStatus.confirmed!==false&&!shopStatus.isOpen&&shopStatus.mode==="auto"&&<div className={styles.catalogNotice} role="status">Fechado agora. Dá para agendar ao continuar.</div>}
        {shopStatus.mode==="test_open"&&!catalogNotice&&<div className={styles.catalogNotice} role="status">Em manutenção · pedidos e agendamentos públicos indisponíveis. Sua sacola está salva.</div>}
        {!comboDraftSafety.safe && <DflNotice tone="warning">Personalização individual de combo ainda não habilitada para compras. Seus outros itens foram preservados; remova apenas o item experimental para continuar.</DflNotice>}
        {catalogNotice && <div className={styles.catalogNotice} role="status"><span>{catalogNotice}</span><DflButton variant="icon" surface="light" aria-label="Fechar aviso" onClick={() => setCatalogNotice("")}><X size={18} aria-hidden="true"/></DflButton></div>}
        {!catalogLoading && catalogError && <div className={styles.catalogWait} role="status"><span>{catalogRefreshing?"Atualizando cardápio…":"Não conseguimos conferir o cardápio atualizado agora."} Sua sacola foi mantido intacta; confirme os preços e a disponibilidade antes de finalizar.</span><DflButton variant="secondary" surface="light" disabled={catalogRefreshing} onClick={()=>void reloadCatalog()}>{catalogRefreshing?"Atualizando…":"Tentar atualizar"}</DflButton></div>}
        {reconciliation?.material && <section className={styles.cartReview} role="status" aria-label="Revisar mudanças da sacola">
          <strong>O cardápio mudou desde que você escolheu</strong>
          <ul>{reconciliation.changes.map(change=><li key={change}>{change}</li>)}</ul>
          {nextSubtotal!==total&&<p>Subtotal: <s>{money(total)}</s> <b>{money(nextSubtotal)}</b></p>}
          <button type="button" onClick={applyCatalogReview}>Atualizar pedido</button>
        </section>}
        {items.length === 0 ? (
          <div className={styles.empty}><ShoppingBag size={40} strokeWidth={1.7} aria-hidden="true"/><strong>Sua sacola está vazia</strong><p>Escolha seus favoritos e volte aqui para finalizar. Se tiver cupom, ele entra na confirmação do pedido.</p>{seen.length > 0 && <div className={styles.seen}><span>Você viu há pouco</span>{seen.map((product) => <button type="button" key={product.id} onClick={() => openModal("product-details", product)}><b>{product.name}</b><i>{money(product.price)}</i></button>)}</div>}<DflButton variant="primary" surface="light" onClick={closeModal}>Explorar cardápio</DflButton></div>
        ) : <>
          {cartSaveFailed() && <BaoNote tone="light">Este aparelho não está deixando guardar a sacola. Finalize sem fechar a página.</BaoNote>}
          <div className={styles.items}>{items.map((item) => <article className={styles.item} key={item.cartId}>
            <div className={styles.itemMedia}>{item.image ? <CatalogThumb product={item} alt="" sizes="(max-width: 420px) 64px, 76px" quality={65}/> : <span aria-hidden="true" className={styles.itemBrand}><BrandMark /></span>}</div>
            <div className={styles.itemInfo}><div className={styles.itemHead}><strong>{item.name}</strong><b>{money(item.price * item.quantity)}</b></div>{item.upsellSourceId && <span className={styles.offerBadge}>Preço especial do combo</span>}{(() => { const owner = catalogIndex.get(item.id); const units = owner ? comboUnits(owner, products) : []; const shared = clientLines(item, units); const parts = owner && item.bundleItems?.length ? displayComposition(owner, products) : []; const perLanche = shared.lines.length > 0; return <>{!perLanche && item.selectedAddons?.length > 0 && <small>+ {describeAddonUnits(item.selectedAddons)}</small>}{parts.length > 0 && <small className={styles.comboInside}>{parts.map((part) => `${part.quantity}× ${part.product?.name || part.label}`).join(" · ")}</small>}{shared.lines.map((line) => <small key={line} data-unit-line>{line}</small>)}{Boolean(item.bundleItems?.length) && ((!perLanche && item.selectedAddons?.length > 0) || item.quantity > 1) && <small className={styles.r235ComboScope}>{!perLanche && item.selectedAddons?.length ? "Extras por porção. " : ""}{item.quantity > 1 ? `Mesma configuração nos ${item.quantity} combos.` : ""}</small>}{shared.note.trim() && <small>Obs.: {shared.note.trim()}</small>}</>; })()}{editableProduct(item) && <button type="button" className={styles.editItem} aria-label={`Alterar ${item.name}`} onClick={() => handleEditItem(item)}>Alterar</button>}{item.quantity > 1 && <i>{money(item.price)} cada</i>}</div>
            <div className={styles.itemActions}><DflQuantity value={<span>{item.quantity}</span>} less={{ label: `Diminuir ${item.name}`, onClick: () => handleDecreaseItem(item.cartId) }} more={{ label: `Aumentar ${item.name}`, disabled: item.quantity >= 30, blocked: Boolean(item.upsellSourceId && remainingUpsellUnits(items, item.upsellSourceId, item.id) <= 0), onClick: () => handleIncreaseItem(item.cartId) }} /><button className={styles.remove} type="button" aria-label={`Remover ${item.name} da sacola`} onClick={() => handleRemoveItem(item.cartId)}><Trash2 size={18} aria-hidden="true"/></button></div>
          </article>)}</div>

          {benefit.state==="address_needed" && <section className={styles.freeDeliveryProgress}><div className={styles.freeDeliveryCopy}><span>Benefício de entrega</span><strong>Depende do endereço</strong></div><small>Há regras diferentes por bairro. Confira o endereço na próxima etapa para saber se há entrega grátis.</small></section>}
          {benefit.state==="estimate" && benefit.threshold!==null && benefit.missing!==null && <section className={styles.freeDeliveryProgress} data-earned={false}><div className={styles.freeDeliveryCopy}><span>Estimativa de entrega grátis</span><strong>{benefit.missing===0?"Meta estimada alcançada":`Faltam ${money(benefit.missing)} pela regra estimada`}</strong></div><div className={styles.freeDeliveryTrack}><i style={{width:`${benefit.progress??0}%`}}/></div><small>{context?.district?"Considera o bairro do rascunho, sujeito à confirmação.":"Considera a regra geral, sem endereço confirmado."} O valor final será conferido na próxima etapa.</small></section>}
          {catalogSource === "hybrid" && invalidSelections.length > 0 && <DflNotice tone="warning">Revise os adicionais de {invalidSelections[0].name}: {invalidSelections[0].hint}. Remova esse item e adicione novamente com as escolhas corretas. Sua sacola foi preservada.</DflNotice>}{!reconciliation&&catalogConfirmed&&<CartPromotionInsight />}{currentUser && <CartRewardLine />}<div className={styles.summary}><div><span>{catalogConfirmed&&!reconciliation?"Subtotal":"Subtotal salvo · a conferir"}</span><strong>{money(total)}</strong></div>{productSavings > 0 && <p className={styles.savings}>Você economizou {money(productSavings)} nos produtos</p>}{shopStatus.mode==="platforms_pickup_only"?<small>Retirada no balcão, sem taxa de entrega.</small>:<><div className={styles.pending}><span>Entrega</span><span>{benefit.state==="estimate"&&benefit.missing===0?"Grátis, a confirmar no endereço":"A calcular"}</span></div><small>Cupom e pagamento ficam na próxima etapa.</small></>}<DflButton variant="primary" surface="light" className={styles.checkout} data-dfl-theme-primary="true" type="button" onClick={handleFinish} disabled={!catalogConfirmed || !comboDraftSafety.safe || Boolean(reconciliation) || (catalogSource === "hybrid" && invalidSelections.length > 0) || checkingOperation || (shopStatus.mode==="test_open" && !currentUser)}>{reconciliation ? "Revise as mudanças acima" : shopStatus.mode==="test_open" && !currentUser ? "Pedidos indisponíveis no momento" : checkingOperation ? "Conferindo funcionamento…" : shopStatus.mode==="platforms_pickup_only" ? "Continuar para retirada" : "Continuar pedido"}</DflButton><DflButton variant="danger" surface="light" className={styles.clear} data-armed={clearArmed} type="button" onClick={handleClearCart}>{clearArmed ? "Confirmar esvaziamento · 8 segundos" : "Esvaziar sacola"}</DflButton>{clearArmed && <DflButton variant="secondary" surface="light" className={styles.cancelClear} type="button" onClick={() => setClearArmed(false)}>Cancelar</DflButton>}</div>
          {!currentUser && !loginIntentAlreadyShown ? <div className={styles.loginCard}><p>Entre com Google para guardar seus pedidos. É opcional.</p><DflButton variant="secondary" surface="light" className={styles.loginGoogle} onClick={() => openModal("login", { returnTo: "cart" })}><GoogleMark/> Entrar com Google</DflButton><DflButton variant="secondary" surface="light" className={styles.guestContinue} onClick={() => {
            // DFL-R100-FINAL-POLISH: dispensar convite sem bloquear pedido de convidado.
            setLoginIntentAlreadyShown(true);
            try { window.sessionStorage.setItem("dfl_login_intent_shown", "1"); } catch { /* sem armazenamento */ }
          }}>Agora não</DflButton></div> : currentUser && orderStats.initialized && !orderStats.loading && !orderStats.error && orderStats.active>0 ? <button className={styles.progress} type="button" data-cx15="active-order" onClick={() => openModal("orders")}><div><strong>Pedido em andamento</strong><span>{orderStats.active}</span></div><small>{orderStats.active === 1 ? "Você tem 1 pedido em andamento." : `Você tem ${orderStats.active} pedidos em andamento.`} Toque para acompanhar.</small></button> : null}

          {suggestions.length > 0 && <section className={styles.smartSuggestions} aria-label="Sugestões para o pedido"><div className={styles.smartList}>{suggestions.map((suggestion) => <button type="button" className={styles.smartCard} key={`${suggestion.kind}-${suggestion.product.id}`} onClick={() => handleSmartSuggestion(suggestion)}><CatalogThumb product={suggestion.product} alt="" sizes="96px" quality={68} /><span className={styles.smartCopy}><small>{suggestion.eyebrow}</small><b>{suggestion.title}</b>{(suggestion.kind==="upsell"||suggestion.kind==="combo")&&<em>{suggestion.description}</em>}{suggestion.saving && suggestion.saving > 0 ? <strong>{suggestion.kind==="upsell" ? "Você economiza " : "Economia se substituir: "}{money(suggestion.saving)}</strong> : null}</span><span className={styles.smartPrice}>{suggestion.kind==="upsell"&&suggestion.explicitUnitPrice!=null?<><del>{money(suggestion.product.price)}</del>{money(suggestion.explicitUnitPrice)}</>:money(suggestion.product.price)}<i>{suggestion.kind==="upsell"?"Adicionar agora +":<>Ver opção<ChevronRight size={14} aria-hidden="true"/></>}</i></span></button>)}</div></section>}

        </>}
      </div>
    </ModalBase>
  );
}

// DFL-R29-CART-PREMIUM

// DFL-R30-CART-SAFETY
// DFL-R32-CART-UNDO
