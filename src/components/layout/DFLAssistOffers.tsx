"use client";
import { DflButton } from "@/components/ui/DflButton";
import { useEffect,useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { useShopStatus } from "@/hooks/useShopStatus";
import { resolveCommercialContextHelp,isBenefitQuestion } from "@/lib/one/commercialContextHelp";
import { getConfirmedCommercialSettings,type CommercialSettings } from "@/lib/commercialSettings";
import { confirmedCartSubtotal } from "@/lib/cartCatalogReconciliation";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { readCheckoutDraft } from "@/lib/checkoutDraft";
import { readCampaignOrigin } from "@/lib/commercialLinks";
import { clientAddonQuantityEnabled } from "@/lib/addonQuantity";
import { resolveBusinessHelp } from "@/lib/one/businessHelp";
import { useCatalog } from "@/hooks/useCatalog";
import type { Product } from "@/data/products";
import { extractDFLIntent, prepareDFLRecommendationCatalog, recommendDFLProducts } from "@/lib/dflAssistRecommendations";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { resolveDFLAssistHelp,type DFLHelpAction } from "@/lib/dflAssistGuidance";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./DFLAssist.module.css";

type Props = { onFindProduct: (name: string) => void; onOpenProduct: (product: Product) => void; onHelpAction?: (action: DFLHelpAction) => void };
const currency = (value: number) => value.toLocaleString("pt-BR", {style:"currency", currency:"BRL"});
/** Recomenda apenas itens do catalogo atual; nunca cria ou altera pedido. */
export function DFLAssistOffers({ onFindProduct, onOpenProduct,onHelpAction }: Props) {
  // DFL-R64-DIRECT-PRODUCT: nunca cria pedido ou muda precos.
  const { confirmedProducts: products,allAddons, loading, error, source } = useCatalog();
  const cart=useCartStore(state=>state.items);
  const uid=useAuthStore(state=>state.currentUser?.uid??null);
  const authLoading=useAuthStore(state=>state.loading);
  const shopStatus=useShopStatus();
  const [people, setPeople] = useState<number | undefined>(undefined);
  const [query, setQuery] = useState("");
  const queryRef=useRef<HTMLInputElement>(null);
  const [budgetInput, setBudgetInput] = useState("");
  const [onlyCombos, setOnlyCombos] = useState(false);
  // DFL-R45-ASSIST: exibicao progressiva, sem remover resultados.
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // DFL-R89-ADMIN-MACRO: ordenacao apenas visual; resultado sempre vem do catalogo confirmado.
  const [offerSort, setOfferSort] = useState<"relevance" | "cheapest" | "expensive">("relevance");
  // Centavos inteiros: formato previsível no teclado Android, sem input numérico nativo.
  const budget = budgetInput ? Number(budgetInput) / 100 : undefined;
  const formatBudget = (cents: string) => cents ? currency(Number(cents) / 100) : "";
  const validBudget = budget === undefined || (Number.isFinite(budget) && budget >= 0);
  const intent = useMemo(() => extractDFLIntent(query), [query]);
  const catalogReady = !loading && !error && source === "hybrid" && products.length>0;
  const benefitQuestion=isBenefitQuestion(query);
  const [commercialResult,setCommercialResult]=useState<{query:string;value:CommercialSettings|null}|null>(null);
  const commercial=commercialResult?.query===query?commercialResult.value:null;
  useEffect(()=>{if(!benefitQuestion)return;let alive=true;void getConfirmedCommercialSettings().then(value=>{if(alive)setCommercialResult({query,value})}).catch(()=>{if(alive)setCommercialResult({query,value:null})});return()=>{alive=false};},[benefitQuestion,query]);
  const draft=authLoading?null:readCheckoutDraft(uid);
  const confirmedSubtotal=useMemo(()=>benefitQuestion?confirmedCartSubtotal(cart,products,allAddons,catalogReady,clientAddonQuantityEnabled()):null,[benefitQuestion,cart,products,allAddons,catalogReady]);
  const help=useMemo(()=>{
   const existing=resolveDFLAssistHelp(query);
   if(existing?.topic==="order")return existing;
   return resolveCommercialContextHelp(query,{products,catalogConfirmed:catalogReady,cart,confirmedSubtotal,commercial,
    mode:shopStatus.mode==="platforms_pickup_only"||draft?.deliveryMode==="pickup"?"pickup":"delivery",district:draft?.bairro??"",shop:shopStatus,origin:readCampaignOrigin()})
    ??existing??resolveBusinessHelp(query,shopStatus);
  },[query,shopStatus,products,catalogReady,cart,confirmedSubtotal,commercial,draft?.deliveryMode,draft?.bairro]);
  const recommendationCatalog=useMemo(()=>prepareDFLRecommendationCatalog(products),[products]);
  const offers = useMemo(() => !help && catalogReady && validBudget
    ? recommendDFLProducts(products, { people, budget, onlyCombos, query, sort:offerSort }, 4, recommendationCatalog)
    : [], [help, catalogReady, validBudget, products, people, budget, onlyCombos, query, offerSort, recommendationCatalog]);
  const discoveryHints = useMemo(() => !help && !intent.hasExclusion && intent.terms.length===1 && intent.budget===null && budget===undefined && !onlyCombos && !intent.comboOnly && catalogReady && validBudget && !offers.length && query.trim()
    ? suggestCatalogQueries(products, query, 3)
    : [], [help, intent, budget, onlyCombos, catalogReady, validBudget, offers.length, products, query]);
  // DFL-R100-FINAL-POLISH: limpeza inclui ordenacao, mesmo sem filtros textuais.
  const clearFilters = () => { setQuery(""); setPeople(undefined); setBudgetInput(""); setOnlyCombos(false); setShowAllOffers(false); setOfferSort("relevance"); };
  const orderedOffers=offers;
  const visibleOffers = showAllOffers ? orderedOffers : orderedOffers.slice(0, 2);
  // R102: indice somente em memoria; evita varrer o catalogo para cada componente do combo.
  const productLookup = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const effectiveBudget = intent.budget ?? budget;
  const effectivePeople = intent.people ?? people;
  const effectiveCombos = onlyCombos || intent.comboOnly;
  const editQuery=()=>queryRef.current?.focus();
  const quickQuery=(value:string)=>{setQuery(value);setOnlyCombos(false);setShowAllOffers(false);};
  // DFL-R61-ASSIST-NAVIGATION: texto conversacional nunca vira busca literal por frase inteira.
  // Prioriza produto realmente recomendado, respeitando orcamento e disponibilidade do catalogo.
  const findFromIntent = () => {
    if(help){if(help.action==="catalog")clearFilters();else if(help.action!=="human")onHelpAction?.(help.action);return;}
    if (orderedOffers.length > 0) {
      // DFL-R74-ASSIST-PURCHASE: produto confirmado, sem pesquisa intermediaria.
      onOpenProduct(orderedOffers[0].product);
      return;
    }
    if (discoveryHints.length > 0) {
      onFindProduct(discoveryHints[0]);
      return;
    }
    // Sem resultado valido: manter o usuario no assistente para ajustar os filtros.
  };
  const canFindFromIntent = help ? help.action!=="human"&&Boolean(onHelpAction) : catalogReady && validBudget && (offers.length > 0 || discoveryHints.length > 0);

  return <section className={styles.offers} aria-label="Sugestões do DFL Assist">
    <h3 className={styles.offerTitle}>Como posso ajudar?</h3>
    <label className={styles.offerQueryLabel} htmlFor="dfl-assist-ingredients">O que você está procurando?</label>
    {/* DFL-R88-CATALOG-CHECK: orientação de uso sem inventar produtos. */}
    {!query && !budgetInput && <p className={styles.r88AssistHint}>Experimente “combo para quatro até R$ 60” ou “cadê meu pedido?”.</p>}
    {/* DFL-R95-MACRO: orientacao de pesquisa e limpeza seletiva. */}
    <div className={styles.offerSearchRow} data-help={Boolean(help)}>
      <div className={styles.offerQueryField} data-has-query={Boolean(query)}><input ref={queryRef} id="dfl-assist-ingredients" className={styles.offerQuery} type="search" autoComplete="off" maxLength={100}
        placeholder="Escolher lanche ou tirar dúvida" value={query}
        onChange={e=>{setQuery(e.target.value);setShowAllOffers(false);}}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();findFromIntent();}}}/>
      {query&&<DflButton variant="icon" surface="light" className={styles.offerQueryClear} aria-label="Limpar texto da busca" onClick={()=>{setQuery("");setShowAllOffers(false);editQuery();}}><X size={18} aria-hidden="true"/></DflButton>}</div>
      {!help&&<DflButton variant="primary" surface="light" type="button" data-dfl-theme-primary="true" className={styles.offerSearchAction} disabled={!canFindFromIntent} onClick={findFromIntent} aria-label={offers.length ? "Abrir primeira sugestão" : "Buscar alternativa no cardápio"}>{offers.length ? "Ver" : "Buscar"}</DflButton>}
    </div>
    {help?<section className={styles.contextAnswer} aria-label="Ajuda com seu pedido"><strong>{help.title}</strong><p>{help.guidance}</p>{help.caution&&<small>{help.caution}</small>}{help.action==="human"?<a href={businessWhatsAppUrl("Olá! Preciso de ajuda no site da Da Família Lanches.")} target="_blank" rel="noopener noreferrer">{help.actionLabel}</a>:<DflButton variant="primary" surface="light" type="button" onClick={()=>help.action==="catalog"?clearFilters():onHelpAction?.(help.action)} disabled={help.action!=="catalog"&&!onHelpAction}>{help.actionLabel}</DflButton>}</section>:<>
    <div className={styles.quickSearch} role="group" aria-label="Buscas rápidas">
      <button type="button" aria-pressed={query === "frango"} onClick={()=>quickQuery("frango")}>Frango</button>
      <button type="button" aria-pressed={query === "sem bacon"} onClick={()=>quickQuery("sem bacon")}>Sem bacon</button>
      <button type="button" aria-pressed={query === "bacon"} onClick={()=>quickQuery("bacon")}>Bacon</button>
      <button type="button" aria-pressed={effectiveCombos} onClick={()=>quickQuery("combo")}>Combos</button>
      <button type="button" onClick={()=>{setQuery("Cadê meu pedido?");setShowAllOffers(false);}}>Meu pedido</button>
      <button type="button" onClick={()=>{setQuery("Formas de pagamento");setShowAllOffers(false);}}>Pagamento</button>
      {/* R102: orcamentos ficam unificados nos atalhos logo abaixo do campo de valor;
          quantidade de pessoas ja possui seletor proprio. Menos botoes repetidos. */}
    </div>
    {/* DFL-R60-ASSIST-UX: transparencia sobre filtros reais, nunca promessa de porcao ou ingrediente */}
    {catalogReady && (query.trim() || budgetInput || onlyCombos) && <div className={styles.activeAssistFilters} role="status" aria-live="polite">
      <strong>Considerando sua escolha</strong>
      <span>{effectivePeople === undefined ? "Quantidade não informada" : `${effectivePeople} ${effectivePeople === 1 ? "pessoa" : "pessoas"}`}{(intent.budget ?? budget) != null ? ` · até ${currency((intent.budget ?? budget)!)}` : " · sem limite de preço"}{(onlyCombos || intent.comboOnly) ? " · somente combos" : ""}</span>
      {effectiveBudget!=null&&<small>Valores dos produtos, sem entrega ou adicionais.</small>}
    </div>}
    {intent.hasExclusion && <p className={styles.offerSafety}>Evitar: {intent.excludedTerms.join(", ")}. Produtos que mencionam esses ingredientes não são sugeridos, mas a ausência na descrição NÃO garante ausência no preparo ou contaminação cruzada. Confira com a equipe antes de pedir.</p>}
    <button type="button" className={styles.advancedToggle} aria-expanded={showAdvanced} aria-controls="dfl-assist-advanced" onClick={()=>setShowAdvanced(value=>!value)}>{showAdvanced ? "Ocultar filtros" : "Refinar minha escolha"}</button>
    <div id="dfl-assist-advanced" className={styles.advancedSection} hidden={!showAdvanced}>
    {(intent.people!==null||intent.budget!==null||intent.comboOnly)&&<div className={styles.queryFilterAuthority} id="dfl-assist-query-authority"><span>As escolhas escritas na busca têm prioridade. Edite o texto para alterá-las.</span><DflButton variant="secondary" surface="light" onClick={editQuery}>Editar busca</DflButton></div>}
    <div className={styles.offerFilters}>
      <div className={styles.peopleFilter} role="group" aria-label="Quantidade de pessoas">
        <span>Quantas pessoas?</span>
        <div className={styles.peopleStepper}>
          <button type="button" aria-label="Diminuir pessoas" disabled={intent.people!==null || people === undefined} onClick={() => setPeople(n => n === undefined || n === 1 ? undefined : n-1)}><Minus size={18}/></button>
          <strong aria-live="polite">{effectivePeople === undefined ? "Não informado" : `${effectivePeople} ${effectivePeople === 1 ? "pessoa" : "pessoas"}`}</strong>
          <button type="button" aria-label="Aumentar pessoas" disabled={intent.people!==null || people === 8} onClick={() => setPeople(n => Math.min(8,(n??0)+1))}><Plus size={18}/></button>
        </div>
      </div>
      <label className={styles.budgetFilter}>Orçamento (R$)
        <input inputMode="numeric" type="text" value={intent.budget!==null ? currency(intent.budget) : formatBudget(budgetInput)} disabled={intent.budget!==null} aria-describedby={intent.budget!==null?"dfl-assist-query-authority":undefined}
          onChange={e => setBudgetInput(e.target.value.replace(/\D/g, "").slice(0, 8))}
          placeholder="Sem limite" aria-label="Orçamento em reais, opcional" autoComplete="off" />
      </label>
    </div>
    {/* DFL-R94-MACRO-360 — dicas claras sem conclusoes sobre alergias. */}
    <p className={styles.r94AssistGuidance}>Dica: combine pessoas, orçamento e ingrediente. Os resultados respeitam a disponibilidade informada pelo cardápio.</p>
    {catalogReady && effectiveBudget != null && Number.isFinite(effectiveBudget) && <p className={styles.r97BudgetGuide}>Orçamento considerado: <strong>{currency(effectiveBudget)}</strong>. As recomendações exibidas respeitam esse teto, mas não incluem entrega ou adicionais.</p>}
    {/* DFL-R98-MACRO-FINAL: orçamento rápido sem apagar pesquisa ou tipo de oferta. */}
    <div className={styles.r98BudgetPresets} role="group" aria-label="Limites rapidos de orcamento">
      <span>Orçamento rápido</span>
      {([3000, 4000, 5000, 6000, 8000, 10000] as const).map((cents) => <button type="button" key={cents} disabled={intent.budget!==null} aria-pressed={effectiveBudget === cents/100} data-active={effectiveBudget === cents/100} onClick={() => { setBudgetInput(String(cents)); setShowAllOffers(false); }}>{currency(cents / 100)}</button>)}
      {budgetInput && intent.budget===null && <button type="button" onClick={() => { setBudgetInput(""); setShowAllOffers(false); }}>Sem limite</button>}
    </div>
    <div className={styles.offerFilterFooter}>
      <label className={styles.offerToggle}><input type="checkbox" checked={effectiveCombos} disabled={intent.comboOnly} onChange={e=>{setOnlyCombos(e.target.checked);setShowAllOffers(false);}}/> Mostrar somente combos</label>
      <button type="button" className={styles.offerClearFilters} onClick={clearFilters} disabled={!query && !budgetInput && !onlyCombos && people === undefined && offerSort === "relevance"}>Limpar filtros</button>
    </div>
    {catalogReady && offers.length > 1 && <div className={styles.r89OfferSort} role="group" aria-label="Ordenar sugestões">
      <span>Comparar sugestões</span>
      <div>
        <button type="button" aria-pressed={offerSort === "relevance"} data-active={offerSort === "relevance"} onClick={() => setOfferSort("relevance")}>Recomendadas</button>
        <button type="button" aria-pressed={offerSort === "cheapest"} data-active={offerSort === "cheapest"} onClick={() => setOfferSort("cheapest")}>Mais baratas</button>
        <button type="button" aria-pressed={offerSort === "expensive"} data-active={offerSort === "expensive"} onClick={() => setOfferSort("expensive")}>Maior valor</button>
      </div>
    </div>}
    </div>
    {!validBudget ? <p className={styles.offerNotice}>Confira o orçamento informado.</p> :
     loading ? <p className={styles.offerNotice} role="status">Carregando sugestões do cardápio…</p> :
     !catalogReady ? <p className={styles.offerNotice} role="status">Não consegui atualizar o cardápio agora. Você pode pesquisar ou falar com a equipe.</p> :
     offers.length ? <><ul className={styles.offerList}>{visibleOffers.map(({product,reason,suggestedQuantity,estimatedProductTotal,estimatedServings})=><li key={product.id}>
        <div className={styles.offerImage}>{product.image ? <CatalogImage src={product.image} alt={product.name} sizes="72px" /> : <span aria-hidden="true">DFL</span>}</div>
        <div className={styles.offerCopy}><strong>{product.name}</strong><small className={styles.r94AssistProductType}>{product.bundleItems?.length ? "Combo" : "Lanche ou acompanhamento"}</small><b className={styles.offerPrice}>{currency(product.price)}</b>{effectivePeople!=null&&estimatedServings!==null&&<small>{suggestedQuantity} × {product.name} · {estimatedServings*suggestedQuantity} lanches no total · {currency(estimatedProductTotal)} sem extras ou entrega</small>}<small>{product.bundleItems?.length ? "Ingredientes no detalhe do produto" : reason}</small>
          {/* DFL-R91-GESTAO-COMERCIAL: desconto apenas quando preco anterior valido. */}
          {typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && product.oldPrice > product.price &&
            <small className={styles.r91AssistDiscount}>De {currency(product.oldPrice)} · economia de {currency(product.oldPrice - product.price)}</small>}
          {/* DFL-R90-COMBO-AUDIT: nunca apresentar componente ausente como confirmado. */}
          {Boolean(product.bundleItems?.length) && product.bundleItems!.every((component) => Number.isInteger(component.quantity) && component.quantity > 0 && (productLookup.get(component.productId)?.disponivel !== false && productLookup.has(component.productId))) &&
            <details className={styles.assistComposition}><summary>Ver ingredientes de cada item</summary>
              <ul className={styles.r77BundleParts}>
                {product.bundleItems!.map((component,index)=>{
                  const item=productLookup.get(component.productId);
                  return <li key={`${component.productId}-${index}`}><strong>{component.quantity}× {item?.name ?? "Item não identificado"}</strong>
                    <span>{item?.detailsItems?.filter(Boolean).join(" · ") || item?.description?.trim() || "Consulte os ingredientes com a loja."}</span>
                  </li>;
                })}
              </ul>
              {product.includedExtras && <p className={styles.r77BundleExtras}>Acompanha: {product.includedExtras}</p>}
              <p className={styles.r90AssistComposition}>Confira os ingredientes e adicionais ao escolher o lanche.</p>
            </details>}</div>
        <DflButton variant="primary" surface="light" type="button" data-dfl-theme-primary="true" onClick={()=>onOpenProduct(product)} aria-label={`Abrir detalhes de ${product.name}`}><span>Ver<span className={styles.offerButtonLabel}> produto</span></span></DflButton>
      </li>)}</ul>{offers.length > 2 && <DflButton variant="secondary" surface="light" className={styles.offerMore} aria-expanded={showAllOffers} onClick={()=>setShowAllOffers(value=>!value)}>
        {showAllOffers ? "Mostrar menos sugestões" : `Ver mais ${offers.length-2} sugestões`}
      </DflButton>}</> :
     <div className={styles.offerRecovery}>
       <p className={styles.offerNotice}>Não encontrei opções com esses filtros. Quer tentar de outra forma?</p>
       <div className={styles.r74RecoveryActions} role="group" aria-label="Ajustar busca sem resultados">
         {onlyCombos && !intent.comboOnly && <button type="button" onClick={() => setOnlyCombos(false)}>Ver também avulsos</button>}
         {budgetInput && intent.budget===null && <button type="button" onClick={() => setBudgetInput("")}>Retirar limite de preço</button>}
         {(intent.comboOnly||intent.budget!==null||intent.people!==null)&&<button type="button" onClick={editQuery}>Editar busca e limites</button>}

         <button type="button" onClick={clearFilters}>Recomeçar sugestões</button>
       </div>
       {discoveryHints.length > 0 && <div className={styles.offerDiscovery} aria-label="Alternativas para explorar no cardápio">
         <small>Produtos com nomes parecidos — confira preço e filtros:</small>
         {discoveryHints.map(name => <button type="button" key={name} onClick={() => onFindProduct(name)}>{name}</button>)}
       </div>}
     </div>}
    {/* DFL-R72-ASSIST-INTELIGENTE: transparencia sobre restricoes e resultados. */}
    {catalogReady && validBudget && <p className={styles.offerCount} role="status">{offers.length} {offers.length===1 ? "sugestão" : "sugestões"} do catálogo confirmado</p>}
    <p className={styles.offerNotice}>Confira ingredientes e disponibilidade antes de confirmar.</p>
    </>}
  </section>;
}
// DFL-R33-ASSIST-RECOVERY
