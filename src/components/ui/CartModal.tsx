"use client";
import { displayComposition } from "@/lib/catalogComposition";
import { clientAddonQuantityEnabled, describeAddonUnits } from "@/lib/addonQuantity";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useMemo, useState } from "react";
import { PlatformPickupNotice } from "@/components/ui/PlatformPickupNotice";
import { refreshShopStatus, useShopStatus } from "@/hooks/useShopStatus";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";
import { ModalBase } from "./ModalBase";
import { CartToast } from "./CartToast";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { useCartStore } from "@/store/cart.store";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useCatalog } from "@/hooks/useCatalog";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { remainingUpsellUnits, allocateUpsellLines } from "@/lib/upsellEntitlement";
import { canRestoreClearedCart } from "@/lib/cartRestoreSafety";
import { Trash2, ShoppingCart, X } from "lucide-react";
import {confirmedCartSavings} from "@/lib/cartCommercialEvidence";
import {GoogleMark} from "@/components/auth/GoogleMark";
import styles from "./CartModal.module.css";
import { haptic } from "@/lib/haptics";
import { CartPromotionInsight } from "@/components/ui/CartPromotionInsight";
import { selectSmartCartSuggestions } from "@/lib/smartCart";
import { getCommercialSettings, type CommercialSettings } from "@/lib/commercialSettings";
import { readCheckoutDraft } from "@/lib/checkoutDraft";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { availableAddonsForProduct } from "@/lib/catalog";
import { validAddonSelection, addonPolicyHint } from "@/lib/catalogAddonPolicy";
import { inspectProductSelections } from "@/lib/catalogModifierGroups";
import { inspectLegacyCartForUnitDraft } from "@/lib/comboUnitCartDraft";
import { DflNotice } from "@/components/ui/DflNotice";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });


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
  const { products, allAddons, loading: catalogLoading, error: catalogError, source: catalogSource, refreshing:catalogRefreshing, reload:reloadCatalog } = useCatalog();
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
  const [loginIntentAlreadyShown, setLoginIntentAlreadyShown] = useState(false);
  useEffect(() => { try{setLoginIntentAlreadyShown(window.sessionStorage.getItem("dfl_login_intent_shown") === "1");}catch{/* session storage is optional */} }, []);
  useEffect(() => { let alive=true;void getCommercialSettings().then(value=>{if(alive)setCommercial(value)}).catch(()=>{});return()=>{alive=false}; }, []);
  // V85 R4: preparo puro, sem alterar o carrinho ao abrir o modal.
  // A atualizacao so acontece apos o cliente conferir e confirmar.
  const reconciliation = useMemo(() => {
    // Fallback em falha da API NAO pode sobrescrever preco ou disponibilidade
    // do carrinho persistido. O servidor valida novamente no fechamento.
    if (catalogLoading || !items.length || catalogError || catalogSource !== "hybrid") return null;
    const byId = catalogIndex;
    const next = items.flatMap((item) => {
      const product = byId.get(item.id);
      if (!product || product.disponivel === false) return [];
      const allowed = new Map(availableAddonsForProduct(product, allAddons).map((addon) => [addon.id, addon]));
      const selectedAddons = (item.selectedAddons ?? []).flatMap((addon) => {
        const current = allowed.get(addon.id);
        return !current || current.disponivel === false ? [] : [current];
      });
      const addonsId = selectedAddons.map((addon) => addon.id).sort().join("-");
      const observation = (item.observation ?? "").trim();
      const source = item.upsellSourceId ? byId.get(item.upsellSourceId) : undefined;
      const validUpsell = Boolean(source && source.disponivel !== false && source.upsellProductId === product.id &&
        source.upsellUnitPrice != null && source.upsellUnitPrice >= 0 && source.upsellUnitPrice < product.price);
      const basePrice = validUpsell ? Number(source!.upsellUnitPrice) : Number(product.price);
      const commercialKey = validUpsell ? `upsell:${source!.id}` : "regular";
      return [{ ...product, cartId: `${product.id}|${addonsId}|${observation}|${commercialKey}`,
        quantity: item.quantity, selectedAddons, observation,
        price: basePrice + selectedAddons.reduce((sum, addon) => sum + Number(addon.price), 0),
        ...(validUpsell ? { upsellSourceId: source!.id } : {}) }];
    });
    const compactedRaw = Array.from(next.reduce((map, item) => {
      const previous = map.get(item.cartId);
      map.set(item.cartId, previous ? { ...item, quantity: Math.min(30,previous.quantity + item.quantity) } : item);
      return map;
    }, new Map<string, (typeof next)[number]>()).values());
    const compacted = allocateUpsellLines(compactedRaw);
    const signature = (entries: typeof items) => JSON.stringify(entries.map((item) => ({
      id: item.id, cartId: item.cartId, name: item.name, quantity: item.quantity, price: item.price,
      upsellSourceId: item.upsellSourceId ?? "", observation: item.observation ?? "",
      addons: (item.selectedAddons ?? []).map((addon) => [addon.id, addon.name, addon.price]),
    })));
    if (signature(items) === signature(compacted)) return null;
    const removedNames = [...new Set(items.filter((item) => {
      const oldQuantity = items.filter((old) => old.id === item.id && old.upsellSourceId === item.upsellSourceId)
        .reduce((sum, old) => sum + old.quantity, 0);
      const newQuantity = compacted.filter((updated) => updated.id === item.id && updated.upsellSourceId === item.upsellSourceId)
        .reduce((sum, updated) => sum + updated.quantity, 0);
      return newQuantity < oldQuantity;
    }).map((item) => item.name))];
    return { next: compacted, removedNames, originalSignature: signature(items) };
  }, [allAddons, catalogLoading, catalogError, catalogSource, items, products, catalogIndex]);
  const invalidSelections = useMemo(()=>items.flatMap(item=>{
    const product=catalogIndex.get(item.id);
    if(!product)return [];
    const review=inspectProductSelections(product,(item.selectedAddons??[]).map(a=>a.id),{allowRepeat:clientAddonQuantityEnabled()});
    return !review.valid ? [{name:item.name,hint:review.reason||addonPolicyHint(product)}] : [];
  }),[items,products,catalogIndex]);
  const total = getCartTotal();
  const context=draftContext?.scope===scope?draftContext:null;
  const benefit=projectDeliveryBenefit(commercial,total,{mode:shopStatus.mode==="platforms_pickup_only"||context?.mode==="pickup"?"pickup":"delivery",district:context?.district??"",quoteConfirmed:false,estimate:true});
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const catalogConfirmed=!catalogLoading&&!catalogError&&catalogSource==="hybrid";
  const productSavings=useMemo(()=>confirmedCartSavings(items,catalogIndex,catalogConfirmed&&!reconciliation),[items,catalogIndex,catalogConfirmed,reconciliation]);
  const suggestions=useMemo(()=>catalogConfirmed&&!reconciliation?selectSmartCartSuggestions(items,products,3):[],[items,products,catalogConfirmed,reconciliation]);

  const handleRemoveItem = (cartId: string) => {
    const removed = items.find((item) => item.cartId === cartId);
    if (!removed) return;
    removeItem(cartId); haptic("remove");
    showCartToast({ title: `${removed.name} removido`, message: "Mudou de ideia? Dá para colocar exatamente como estava.", kind: "remove", actionLabel: "Desfazer", onAction: () => { restoreItem(removed); haptic("restore"); showCartToast({ title: `${removed.name} restaurado`, kind: "restore" }); } });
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
      title: "Carrinho esvaziado",
      message: "Mudou de ideia? Restaure os itens antes que o aviso desapareça.",
      kind: "remove", actionLabel: "Desfazer",
      onAction: () => {
        const state = useCartStore.getState();
        if (!canRestoreClearedCart(state.items, snapshot)) {
          showCartToast({ title: "Seu carrinho já mudou", message: "Não restauramos a lista antiga para preservar os itens atuais.", kind: "warning" });
          return;
        }
        state.replaceItems(snapshot);
        haptic("restore");
        showCartToast({ title: "Carrinho restaurado", message: "Confira os itens e preços antes de finalizar.", kind: "restore" });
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
      if(useCartStore.getState().items.reduce((sum,item)=>sum+item.quantity,0)<=before){showCartToast({title:"Limite do carrinho atingido",kind:"warning"});return;}
      haptic("add"); showCartToast({title:suggestion.product.name+" adicionado",message:"Preço especial de "+money(suggestion.explicitUnitPrice)+" aplicado.",kind:"add"}); return;
    }
    haptic("step");
    openModal("product-details",suggestion.product);
  };

  const applyCatalogReview = () => {
    if (!reconciliation) return;
    // Mudancas feitas no carrinho durante a revisao nunca sao sobrescritas.
    const current = useCartStore.getState().items;
    const signature = (entries: typeof items) => JSON.stringify(entries.map((item) => ({
      id: item.id, cartId: item.cartId, name: item.name, quantity: item.quantity, price: item.price,
      upsellSourceId: item.upsellSourceId ?? "", observation: item.observation ?? "",
      addons: (item.selectedAddons ?? []).map((addon) => [addon.id, addon.name, addon.price]),
    })));
    if (signature(current) !== reconciliation.originalSignature) {
      setCatalogNotice("Seu carrinho mudou. Confira os itens antes de atualizar.");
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
    if(!catalogConfirmed){setCatalogNotice("Atualize o cardápio para confirmar os preços e a disponibilidade. Seu carrinho está salvo.");return;}
    if (!comboDraftSafety.safe) { setCatalogNotice("Há uma personalização de combo ainda não disponível para compra. Remova esse item experimental e adicione o produto novamente pelo cardápio."); return; }
    if (reconciliation) { setCatalogNotice("Confira e confirme as mudanças do carrinho antes de finalizar."); return; }
    if (catalogSource==="hybrid" && invalidSelections.length){setCatalogNotice(`Revise os adicionais de ${invalidSelections[0].name}: ${invalidSelections[0].hint}. Remova o item e adicione novamente com as opções corretas.`);return;}
    setCheckingOperation(true);
    try {
      const {status,testAccess}=await getCheckoutStoreAccess(currentUser?.email,true);
      if(status.mode==="test_open"&&!testAccess){setCatalogNotice("Estamos em manutenção. Pedidos e agendamentos indisponíveis; seu carrinho está salvo.");return;}
      openModal("checkout");
    } catch {setCatalogNotice("Não foi possível confirmar o funcionamento da loja. Tente novamente.");}
    finally {setCheckingOperation(false);}
  };

  return (
    <ModalBase title={`Seu carrinho${itemCount ? ` · ${itemCount} item${itemCount === 1 ? "" : "s"}` : ""}`} onClose={closeModal}>
      <div className={styles.body}>
        <CartToast placement="cart"/>
        {shopStatus.mode==="platforms_pickup_only"&&<PlatformPickupNotice compact/>}
        {shopStatus.confirmed!==false&&!shopStatus.isOpen&&shopStatus.mode==="auto"&&<div className={styles.catalogNotice} role="status">Pedidos imediatos fechados agora. Você pode consultar horários de agendamento ao continuar.</div>}
        {shopStatus.mode==="test_open"&&<div className={styles.catalogNotice} role="status">Em manutenção · pedidos e agendamentos públicos indisponíveis. Seu carrinho está salvo.</div>}
        {!comboDraftSafety.safe && <DflNotice tone="warning">Personalização individual de combo ainda não habilitada para compras. Seus outros itens foram preservados; remova apenas o item experimental para continuar.</DflNotice>}
        {catalogNotice && <div className={styles.catalogNotice} role="status"><span>{catalogNotice}</span><DflButton variant="icon" surface="light" aria-label="Fechar aviso" onClick={() => setCatalogNotice("")}><X size={18} aria-hidden="true"/></DflButton></div>}
        {!catalogLoading && catalogError && <div className={styles.catalogWait} role="status"><span>{catalogRefreshing?"Atualizando cardápio…":"Não conseguimos conferir o cardápio atualizado agora."} Seu carrinho foi mantido intacto; confirme os preços e a disponibilidade antes de finalizar.</span><DflButton variant="secondary" surface="light" disabled={catalogRefreshing} onClick={()=>void reloadCatalog()}>{catalogRefreshing?"Atualizando…":"Tentar atualizar"}</DflButton></div>}
        {reconciliation && <section className={styles.cartReview} role="status" aria-label="Revisar mudanças do carrinho">
          <div><strong>Seu cardápio mudou</strong><p>Encontramos diferenças de preço, adicionais ou disponibilidade. Nada foi removido do seu carrinho: confira antes de atualizar.</p>
            {reconciliation.removedNames.length > 0 && <small>Itens indisponíveis ou quantidade ajustada: {reconciliation.removedNames.slice(0, 4).join(", ")}{reconciliation.removedNames.length > 4 ? " e outros" : ""}.</small>}</div>
          <div className={styles.reviewTotals}><div><span>Subtotal atual</span><strong>{money(total)}</strong></div><div><span>Subtotal após revisão</span><strong>{money(reconciliation.next.reduce((sum,item)=>sum+item.price*item.quantity,0))}</strong></div></div><details className={styles.reviewDetails}><summary>Conferir itens após atualização</summary>{reconciliation.next.length?<ul>{reconciliation.next.map(item=><li key={item.cartId}><span>{item.quantity} × {item.name}{item.selectedAddons.length>0&&<small>+ {item.selectedAddons.map(a=>a.name).join(", ")}</small>}</span><b>{money(item.price*item.quantity)}</b></li>)}</ul>:<p>Nenhum item continua disponível nesta revisão.</p>}</details><DflButton variant="primary" surface="light" onClick={applyCatalogReview}>Conferi, atualizar meu pedido</DflButton>
        </section>}
        {items.length === 0 ? (
          <div className={styles.empty}><ShoppingCart size={40} strokeWidth={1.7} aria-hidden="true"/><strong>Seu carrinho está vazio</strong><p>Escolha seus favoritos e volte aqui para finalizar.</p><DflButton variant="primary" surface="light" onClick={closeModal}>Explorar cardápio</DflButton></div>
        ) : <>
          <div className={styles.items}>{items.map((item) => <article className={styles.item} key={item.cartId}>
            <div className={styles.itemMedia}>{item.image ? <CatalogImage src={item.image} alt="" sizes="(max-width: 420px) 64px, 76px" quality={65}/> : <span aria-hidden="true">DFL</span>}</div>
            <div className={styles.itemInfo}><strong>{item.name}</strong>{item.upsellSourceId && <span className={styles.offerBadge}>PREÇO ESPECIAL DO COMBO</span>}{item.selectedAddons?.length > 0 && <small>+ {describeAddonUnits(item.selectedAddons)}</small>}{Boolean(item.bundleItems?.length) && (() => { const owner = catalogIndex.get(item.id); const parts = owner ? displayComposition(owner, products) : []; return <>{parts.length > 0 && <small className={styles.comboInside}><b>Inclui</b>{parts.map((part) => <span key={part.key}>{part.quantity}× {part.product?.name || part.label}{part.key.startsWith("name-") ? " (anunciado; confirmar)" : ""}</span>)}</small>}{(item.selectedAddons?.length > 0 || item.quantity > 1) && <small className={styles.r235ComboScope}>{item.selectedAddons?.length ? "Extras cobrados por porção (1 unidade = 1 porção). " : ""}{item.quantity > 1 ? `Mesma configuração nos ${item.quantity} combos.` : ""}</small>}</>; })()}{item.observation?.trim() && <small>Obs.: {item.observation.trim()}</small>}<b>{money(item.price * item.quantity)}</b>{item.quantity > 1 && <i>{money(item.price)} cada</i>}</div>
            <div className={styles.itemActions}><div className={styles.stepper}><button type="button" aria-label={`Diminuir ${item.name}`} onClick={() => handleDecreaseItem(item.cartId)}>−</button><span>{item.quantity}</span><button type="button" aria-label={`Aumentar ${item.name}`} disabled={item.quantity >= 30} aria-disabled={Boolean(item.upsellSourceId && remainingUpsellUnits(items, item.upsellSourceId, item.id) <= 0)} onClick={() => handleIncreaseItem(item.cartId)}>+</button></div><button className={styles.remove} type="button" aria-label={`Remover ${item.name} do carrinho`} onClick={() => handleRemoveItem(item.cartId)}><Trash2 size={18} aria-hidden="true"/></button></div>
          </article>)}</div>

          {benefit.state==="address_needed" && <section className={styles.freeDeliveryProgress}><div className={styles.freeDeliveryCopy}><span>BENEFÍCIO DE ENTREGA</span><strong>Depende do endereço</strong></div><small>Há regras diferentes por bairro. Confira o endereço na próxima etapa para saber se há entrega grátis.</small></section>}
          {benefit.state==="estimate" && benefit.threshold!==null && benefit.missing!==null && <section className={styles.freeDeliveryProgress} data-earned={false}><div className={styles.freeDeliveryCopy}><span>ESTIMATIVA DE ENTREGA GRÁTIS</span><strong>{benefit.missing===0?"Meta estimada alcançada":`Faltam ${money(benefit.missing)} pela regra estimada`}</strong></div><div className={styles.freeDeliveryTrack}><i style={{width:`${benefit.progress??0}%`}}/></div><small>{context?.district?"Considera o bairro do rascunho, sujeito à confirmação.":"Considera a regra geral, sem endereço confirmado."} O valor final será conferido na próxima etapa.</small></section>}
          {catalogSource === "hybrid" && invalidSelections.length > 0 && <DflNotice tone="warning">Revise os adicionais de {invalidSelections[0].name}: {invalidSelections[0].hint}. Remova esse item e adicione novamente com as escolhas corretas. Seu carrinho foi preservado.</DflNotice>}{!reconciliation&&catalogConfirmed&&<CartPromotionInsight />}{productSavings > 0 && <div className={styles.savings}><span>Você economizou nos produtos</span><strong>{money(productSavings)}</strong></div>}<div className={styles.summary}><div><span>{catalogConfirmed&&!reconciliation?"Subtotal":"Subtotal salvo · a conferir"}</span><strong>{money(total)}</strong></div><small>{shopStatus.mode==="platforms_pickup_only"?"Retirada no balcão, sem taxa de entrega.":"Entrega, descontos e forma de pagamento são confirmados na próxima etapa."}</small><DflButton variant="primary" surface="light" className={styles.checkout} data-dfl-theme-primary="true" type="button" onClick={handleFinish} disabled={!catalogConfirmed || !comboDraftSafety.safe || Boolean(reconciliation) || (catalogSource === "hybrid" && invalidSelections.length > 0) || checkingOperation}>{reconciliation ? "Revise as mudanças acima" : checkingOperation ? "Conferindo funcionamento…" : shopStatus.mode==="platforms_pickup_only" ? "Continuar para retirada" : "Continuar para finalizar"}</DflButton><DflButton variant="danger" surface="light" className={styles.clear} data-armed={clearArmed} type="button" onClick={handleClearCart}>{clearArmed ? "Confirmar esvaziamento · 8 segundos" : "Esvaziar carrinho"}</DflButton>{clearArmed && <DflButton variant="secondary" surface="light" className={styles.cancelClear} type="button" onClick={() => setClearArmed(false)}>Cancelar</DflButton>}</div>
          {!currentUser && !loginIntentAlreadyShown ? <div className={styles.loginCard}><strong>Quer agilizar os próximos pedidos?</strong><p>Entrar com Google é opcional: salva seu histórico e seus dados entre dispositivos. Você também pode finalizar como convidado.</p><DflButton variant="primary" onClick={() => openModal("login", { returnTo: "cart" })}><GoogleMark/> Entrar com Google</DflButton><DflButton variant="secondary" surface="light" className={styles.guestContinue} onClick={() => {
            // DFL-R100-FINAL-POLISH: dispensar convite sem bloquear pedido de convidado.
            setLoginIntentAlreadyShown(true);
            try { window.sessionStorage.setItem("dfl_login_intent_shown", "1"); } catch { /* sem armazenamento */ }
          }}>Agora não</DflButton></div> : currentUser && orderStats.initialized && !orderStats.loading && !orderStats.error && orderStats.active>0 ? <button className={styles.progress} type="button" data-cx15="active-order" onClick={() => openModal("orders")}><div><strong>Pedido em andamento</strong><span>{orderStats.active}</span></div><small>{orderStats.active === 1 ? "Você tem 1 pedido em andamento." : `Você tem ${orderStats.active} pedidos em andamento.`} Toque para acompanhar.</small></button> : null}

          {suggestions.length > 0 && <section className={styles.smartSuggestions} aria-label="Sugestões para o pedido"><div className={styles.smartHead}><strong>Que tal complementar seu pedido?</strong><span>Sugestões baseadas no que já está no carrinho.</span></div><div className={styles.smartList}>{suggestions.map((suggestion) => <button type="button" className={styles.smartCard} key={`${suggestion.kind}-${suggestion.product.id}`} onClick={() => handleSmartSuggestion(suggestion)}><CatalogThumb product={suggestion.product} alt="" sizes="96px" quality={68} /><span className={styles.smartCopy}><small>{suggestion.eyebrow}</small><b>{suggestion.title}</b><em>{suggestion.description}</em>{suggestion.saving && suggestion.saving > 0 ? <strong>{suggestion.kind==="upsell" ? "Você economiza " : "Economia se substituir: "}{money(suggestion.saving)}</strong> : null}</span><span className={styles.smartPrice}>{suggestion.kind==="upsell"&&suggestion.explicitUnitPrice!=null?<><del>{money(suggestion.product.price)}</del>{money(suggestion.explicitUnitPrice)}</>:money(suggestion.product.price)}<i>{suggestion.kind==="upsell"?"Adicionar agora +":"Ver opção ›"}</i></span></button>)}</div></section>}

        </>}
      </div>
    </ModalBase>
  );
}

// DFL-R29-CART-PREMIUM

// DFL-R30-CART-SAFETY
// DFL-R32-CART-UNDO
