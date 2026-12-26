"use client";

import { searchPreferences } from "@/lib/searchPreferences";
import { publicOrderPresentation, sitePublicStage } from "@/lib/publicOrderProjection";
import { BaoHint, BaoNote } from "@/components/ui/BaoNote";
import { ChevronLeft, ChevronRight, Search, Tag, X, SearchX, Sparkles, ArrowRight } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { productHref } from "@/lib/productRoutes";
import { normalizarStatus } from "@/lib/orderUtils";
import { readGuestIdentity, readGuestOrders, type GuestIdentity, type GuestOrderMemory } from "@/lib/guestContinuity";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { DflButton } from "@/components/ui/DflButton";
import { PlatformPickupNotice } from "@/components/ui/PlatformPickupNotice";
import { resolveOperationalNotice } from "@/lib/storeSchedule";
import { OperationalNoticeArt } from "@/components/ui/OperationalNoticeArt";
import { OriginWelcome } from "@/components/home/OriginWelcome";
import { VisualCampaignBanner } from "@/components/layout/VisualCampaignBanner";
import { campaignMatchesCatalogOffer, useVisualCampaign, useVisualCampaignDate, useVisualCampaignSettled } from "@/components/layout/VisualCampaignProvider";
import { resolveShowcaseVariant } from "@/lib/visualCampaigns";
import { getOrderScheduleSlots } from "@/lib/orderScheduling";
import { restaurantSchema,jsonLd } from "@/lib/publicRestaurantSchema";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import type { Product } from "@/data/products";
import { useCatalog } from "@/hooks/useCatalog";
import { useCatalogCategories } from "@/hooks/useCatalogCategories";
import { compareCatalogProducts } from "@/lib/catalog";
import { useShopStatus } from "@/hooks/useShopStatus";
import type { ShopStatus } from "@/lib/shopStatus";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import dynamic from "next/dynamic";
import styles from "./page.module.css";

// Só existem para cliente logado: não entram no JavaScript inicial do visitante.
const ActiveOrderBanner = dynamic(() => import("@/components/ui/ActiveOrderBanner").then(m => m.ActiveOrderBanner), { ssr: false });
const LastOrderCard = dynamic(() => import("@/components/home/LastOrderCard").then(m => m.LastOrderCard), { ssr: false });
import { CustomerExperiencePrompt } from "@/components/home/CustomerExperiencePrompt";
import { CustomerPwaInvite } from "@/components/home/CustomerPwaInvite";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { isGuestPixPending, isPixPaymentPending } from "@/lib/baoMoments";

import { readBaoPeople } from "@/lib/baoPlan";
import { CATALOG_SEARCH_EVENT, didYouMean, rankCatalogProducts, restrictionSearch, searchNotAProduct } from "@/lib/catalogSearch";
import { isCatalogRelationQuery, searchCatalogRelations } from "@/lib/one/catalogKnowledge";
import { catalogRelationLabel } from "@/lib/one/catalogKnowledgeAdapter";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { sendBaoSignal } from "@/lib/baoSignalClient";
import { useBaoKnowledge } from "@/hooks/useBaoKnowledge";
import { applyAliases } from "@/lib/baoKnowledge";
import { pricePerLitre, pricePerSandwich, recoverIntentSearch, searchByIntent } from "@/lib/baoAdvisor";
import { draftedProductIds } from "@/lib/productDraft";
import { readRecentProductIds, rememberRecentProductId } from "@/lib/recentProductViews";
import { clearSavedProductIds, readSavedProductIds } from "@/lib/savedProductIds";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });



function money(value: number) {
  return BRL.format(value);
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// Texto fixo: a antiga animação redesenhava a vitrine inteira várias vezes por segundo.
const SEARCH_PLACEHOLDER = "O que vamos pedir hoje?";

export default function Home({ seedStatus = null }: { seedStatus?: ShopStatus | null }) {
  const campaign = useVisualCampaign();
  const campaignDate = useVisualCampaignDate();
  const campaignSettled = useVisualCampaignSettled();
  const openModal = useUIStore((s) => s.openModal);
  useEffect(()=>{const url=new URL(window.location.href);if(url.searchParams.get("pedidos")==="1"){const focus=url.searchParams.get("pedido");if(focus&&/^[A-Za-z0-9_-]{1,160}$/.test(focus)){try{sessionStorage.setItem("dfl-focus-order-v1",focus)}catch{/* opcional */}}url.searchParams.delete("pedidos");url.searchParams.delete("pedido");window.history.replaceState(window.history.state,"",url.pathname+url.search+url.hash);openModal("orders");}},[openModal]);
  const activeModal = useUIStore((s) => s.activeModal);
  const assistOpen=useUIStore(s=>s.assistOpen);
  const mobileMenuOpen = useUIStore((s) => s.isMobileMenuOpen);
  const [catalogSearchFocused, setCatalogSearchFocused] = useState(false);
  // A reserva do aviso evita pulo de layout enquanto o horário é confirmado; se a confirmação demora, o espaço é devolvido (um pequeno ajuste é melhor que um buraco fixo no cardápio).
  const [noticeReserveExpired, setNoticeReserveExpired] = useState(false);
  const [searchSuggestionsOpen, setSearchSuggestionsOpen] = useState(false);
  const currentUser = useAuthStore((s) => s.currentUser);
  const { activeOrders: baoActiveOrders } = useCustomerOrders(currentUser);
  const shopStatus = useShopStatus();
  // Até o navegador confirmar, o aviso e o Modo Plataforma seguem o que o servidor leu.
  const noticeStatus = shopStatus.confirmed === true ? shopStatus : seedStatus ?? shopStatus;
  const storeProfile = useStoreProfile();
  const [operationNow,setOperationNow]=useState(()=>Date.now());
  useEffect(()=>{
    const sync=()=>{if(document.visibilityState==="visible")setOperationNow(Date.now())};
    sync();const timer=window.setInterval(sync,15000);
    const boundaryTimers=[noticeStatus.operationalNotice?.startsAt,noticeStatus.operationalNotice?.expiresAt].filter((value):value is number=>typeof value==="number"&&value>Date.now()).map(value=>window.setTimeout(sync,Math.min(2147483647,value-Date.now())));
    document.addEventListener("visibilitychange",sync);
    return()=>{window.clearInterval(timer);boundaryTimers.forEach(id=>window.clearTimeout(id));document.removeEventListener("visibilitychange",sync)}
  },[noticeStatus.operationalNotice]);
  const operationalNotice=resolveOperationalNotice(noticeStatus,operationNow);
  const [schedulingAvailable,setSchedulingAvailable]=useState(false);
  useEffect(()=>{let alive=true;setSchedulingAvailable(false);if(shopStatus.mode==="platforms_pickup_only"&&!shopStatus.isOpen){void getOrderScheduleSlots().then(slots=>{if(alive)setSchedulingAvailable(slots.some(s=>!s.disabled));}).catch(()=>{});}return()=>{alive=false};},[shopStatus.mode,shopStatus.isOpen]);
  // O índice de relações (ingredientes, "sem cebola") só é montado quando a busca pede; não pesa na abertura.
  const [needsRelations,setNeedsRelations]=useState(false);
  const { products: catalogProducts, source: catalogSource, loading: catalogLoading, stale: catalogStale, error: catalogError, refreshing:catalogRefreshing, reload: reloadCatalog, relationIndex } = useCatalog({withRelations:needsRelations});
  // Autoridade dos dados: sem cardápio confirmado nem guardado, o catálogo local de reserva NÃO é exibido
  // (preços/ofertas/contagens provisórios mudavam depois do carregamento): só o esqueleto aparece.
  // Com o último cardápio confirmado guardado (`catalogStale`), a vitrine mantém a continuidade visual enquanto o
  // servidor confirma; ofertas, banner e dados estruturados continuam aguardando a confirmação.
  const catalogRevealed = !catalogLoading || catalogStale;
  const products = useMemo(() => (catalogRevealed ? catalogProducts : []), [catalogRevealed, catalogProducts]);
  const [isOnline, setIsOnline] = useState(true);
  const { activeCategories: categories } = useCatalogCategories();
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchScrollPending = useRef(false);
  const [searchSubmitSeq, setSearchSubmitSeq] = useState(0);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault(); searchInputRef.current?.focus(); searchInputRef.current?.select();
      } else if (event.key === "Escape" && document.activeElement === searchInputRef.current) {
        setSearch(""); searchInputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);
  const deferredSearch = useDeferredValue(search);
  // Outros nomes ensinados no Admin; só lê quando há busca.
  const knowledge = useBaoKnowledge(Boolean(search.trim()));
  const [activeCategory, setActiveCategory] = useState<string>("todos");
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [offerIndex,setOfferIndex]=useState(0);
  const [offerOverflow,setOfferOverflow]=useState(false);
  const offerRail=useRef<HTMLDivElement>(null);
  const [offersOpenRequest,setOffersOpenRequest] = useState(0);
  const [highlightOffers,setHighlightOffers] = useState(false);
  const offersScrollPending = useRef(false);
  useEffect(()=>{
    const expand=()=>{offersScrollPending.current=true;setShowAllOffers(true);setOffersOpenRequest(value=>value+1);setSearch("");setActiveCategory("todos");};
    window.addEventListener("dfl:campaign-offers-open",expand);
    return()=>window.removeEventListener("dfl:campaign-offers-open",expand);
  },[]);
  useEffect(()=>{
    if(!showAllOffers||!offersScrollPending.current)return;
    offersScrollPending.current=false;
    const target=document.getElementById("dfl-family-offers");
    if(!target)return;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({behavior:reduced?"auto":"smooth",block:"start"});
    const frame=window.requestAnimationFrame(()=>setHighlightOffers(true));
    const timer=window.setTimeout(()=>setHighlightOffers(false),1500);
    return()=>{window.cancelAnimationFrame(frame);window.clearTimeout(timer);};
  },[showAllOffers,offersOpenRequest]);
  const [recentProductIds, setRecentProductIds] = useState<string[]>([]);
  const [savedProductIds, setSavedProductIds] = useState<string[]>([]);
  const [clearFavoritesConfirm, setClearFavoritesConfirm] = useState(false);
  useEffect(() => {
    const sync = () => setSavedProductIds(readSavedProductIds());
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("dfl:saved-products-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("dfl:saved-products-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    const sync = () => setRecentProductIds(readRecentProductIds());
    sync();
    window.addEventListener("pageshow", sync);
    return () => window.removeEventListener("pageshow", sync);
  }, []);
  const menuCategories = useMemo(() => {
    const availableCategoryIds = new Set(
      products.filter((product) => product.disponivel !== false).map((product) => product.category),
    );
    return categories.filter((category) => availableCategoryIds.has(category.id));
  }, [categories, products]);
  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity | null>(null);
  const [guestLastOrder, setGuestLastOrder] = useState<GuestOrderMemory | null>(null);

  useEffect(() => {
    // Uma busca no Header feita de pagina interna continua na Home.
    const frame=window.requestAnimationFrame(()=>{
      try {
        const pending = window.sessionStorage.getItem("dfl:pending-catalog-search");
        if (pending !== null) {
          window.sessionStorage.removeItem("dfl:pending-catalog-search");
          setSearch(pending.slice(0, 100));
          if (pending.trim()) setActiveCategory("todos");
        }
      } catch { /* armazenamento indisponivel */ }
    });
    return()=>window.cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(CATALOG_SEARCH_EVENT, { detail: search }));
  }, [search]);

  // R30: categorias visiveis indexadas uma unica vez por atualizacao.
  const visibleCategoryIds = useMemo(() => new Set(categories.map((category) => category.id)), [categories]);
  // Frase com pessoas, orçamento ou preço vai para o motor do Bão, mesmo que tenha "sem X".
  const phraseSearch = useMemo(() => !deferredSearch.trim() ? null : searchByIntent(products.filter(p => visibleCategoryIds.has(p.category)), deferredSearch), [deferredSearch, products, visibleCategoryIds]);
  const relationQuery=!phraseSearch&&isCatalogRelationQuery(deferredSearch);
  const liveRelationQuery=isCatalogRelationQuery(search)&&!searchByIntent(products, search);
  if((relationQuery||liveRelationQuery)&&!needsRelations)setNeedsRelations(true);
  const relationHits=useMemo(()=>relationQuery?new Map(searchCatalogRelations(relationIndex??[],deferredSearch).map(h=>[h.id,h])):new Map(),[relationIndex,relationQuery,deferredSearch]);
  const liveRelationHits=useMemo(()=>liveRelationQuery?new Map(searchCatalogRelations(relationIndex??[],search).map(h=>[h.id,h])):new Map(),[relationIndex,liveRelationQuery,search]);
  // "sem X": quando nada está confirmado como completo, mostra o que não traz o item e o que deixa retirar.
  const restriction = useMemo(() => !deferredSearch.trim() || phraseSearch || relationHits.size ? null
    : restrictionSearch(products.filter(p => p.disponivel !== false && visibleCategoryIds.has(p.category)), deferredSearch), [deferredSearch, phraseSearch, relationHits, products, visibleCategoryIds]);
  // Pedido em frase ("barato pra 4 pessoas") usa o motor do Bão na própria busca; nome do cardápio continua direto.
  const intentSearch = phraseSearch;
  const drafted = useMemo(() => activeModal ? new Set<string>() : draftedProductIds(currentUser?.uid ?? "anon"), [activeModal, currentUser]);
  const intentNotes = useMemo(() => new Map((intentSearch?.results ?? []).filter(r => r.suggestedQuantity > 1).map(r => [r.product.id, `${r.suggestedQuantity} unidades: ${money(r.estimatedProductTotal)}`])), [intentSearch]);
  const filtered = useMemo(() => {
    const term = normalize(deferredSearch);
    const visibleCategories = visibleCategoryIds;
    const base = products.filter((product) => {
      if (product.disponivel === false) return false;
      if (!visibleCategories.has(product.category)) return false;
      // R84: termo buscado deve procurar no catálogo visível INTEIRO.
      // O filtro por categoria só limita a navegação sem uma busca ativa.
      return Boolean(term) || activeCategory === "todos" || product.category === activeCategory;
    });
    if(restriction)return [...restriction.free,...restriction.removable];
    if(relationQuery){const byId=new Map(base.map(p=>[p.id,p]));return Array.from(relationHits.keys()).map(id=>byId.get(id)).filter((p):p is Product=>Boolean(p));}
    if(intentSearch){const byId=new Map(base.map(p=>[p.id,p]));return intentSearch.results.map(r=>byId.get(r.product.id)).filter((p):p is Product=>Boolean(p));}
    return term ? rankCatalogProducts(base, applyAliases(term, knowledge)) : base;
  }, [activeCategory, visibleCategoryIds, products, deferredSearch,relationQuery,relationHits,restriction,intentSearch,knowledge]);

  // Busca que não achou nada vira contagem anônima para o gestor (depois que a pessoa para de digitar).
  useEffect(() => {
    if (catalogLoading || relationQuery || filtered.length || deferredSearch.trim().length < 3 || searchNotAProduct(deferredSearch)) return;
    const timer = window.setTimeout(() => sendBaoSignal("search", deferredSearch), 2_500);
    return () => window.clearTimeout(timer);
  }, [catalogLoading, relationQuery, filtered.length, deferredSearch]);

  // R62: sugestoes derivadas somente do catalogo local ja carregado.
  const liveSearchMatches = useMemo(() => {
    if (search.trim().length < 2) return [];
    const eligible = products.filter(product => product.disponivel !== false && visibleCategoryIds.has(product.category));
    if(liveRelationQuery){const byId=new Map(eligible.map(p=>[p.id,p]));return Array.from(liveRelationHits.keys()).map(id=>byId.get(id)).filter((p):p is Product=>Boolean(p));}
    const understood = searchByIntent(eligible, search);
    const restricted = !understood && !liveRelationHits.size ? restrictionSearch(eligible, search) : null;
    if (restricted) return [...restricted.free, ...restricted.removable];
    return understood ? understood.results.map(r => r.product) : rankCatalogProducts(eligible, applyAliases(search, knowledge));
  }, [products, visibleCategoryIds, search,liveRelationQuery,liveRelationHits,knowledge]);
  // Mesma compreensão do Bão na busca: sugere a grafia e avisa quando o item pedido está pausado.
  const available = useMemo(() => products.filter(p => p.disponivel !== false && visibleCategoryIds.has(p.category)), [products, visibleCategoryIds]);
  const suggestion = useMemo(() => !catalogLoading && !relationQuery && !intentSearch && deferredSearch.trim() ? didYouMean(available, applyAliases(deferredSearch, knowledge)) : null, [catalogLoading, relationQuery, intentSearch, available, deferredSearch, knowledge]);
  const paused = useMemo(() => !catalogLoading && !filtered.length && deferredSearch.trim().length >= 3 ? rankCatalogProducts(products.filter(p => p.disponivel === false), applyAliases(deferredSearch, knowledge))[0] ?? null : null, [catalogLoading, filtered.length, products, deferredSearch, knowledge]);
  const submitCatalogSearch = (selected?: string) => {
    const term = (selected ?? search).trim();
    if (!term) return;
    if (selected) setSearch(term);
    setActiveCategory("todos");
    setSearchSuggestionsOpen(false);
    searchScrollPending.current = true;
    setSearchSubmitSeq(value => value + 1);
    searchInputRef.current?.blur();
  };
  useEffect(() => {
    if (!searchScrollPending.current || catalogLoading || !search.trim() ||
        deferredSearch.trim() !== search.trim()) return;
    const target = document.getElementById("dfl-search-results");
    if (!target) return;
    searchScrollPending.current = false;
    const frame = window.requestAnimationFrame(() => {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [catalogLoading, deferredSearch, search, searchSubmitSeq]);

  // R33: alternativas reais somente quando a busca nao retornou produtos.
  const catalogRecovery = useMemo(() => {
    if (relationQuery || catalogLoading || filtered.length || !deferredSearch.trim() || search.trim() !== deferredSearch.trim()) return [];
    const available = products.filter(candidate => candidate.disponivel !== false && visibleCategoryIds.has(candidate.category));
    return suggestCatalogQueries(available, deferredSearch, 4);
  }, [catalogLoading, filtered.length, products, visibleCategoryIds, deferredSearch, search,relationQuery]);

  const intentRecovery = useMemo(() => intentSearch && !catalogLoading && !filtered.length ? recoverIntentSearch(products.filter(p => visibleCategoryIds.has(p.category)), deferredSearch) : null, [intentSearch, catalogLoading, filtered.length, products, visibleCategoryIds, deferredSearch]);
  const baoOffersSearch = Boolean(search.trim()) && !intentRecovery && !relationQuery;
  const emptyCategory = /hamb|artesan/i.test(search) ? categories.find((category) => category.id === "artesanais") : categories.find((category) => category.id === (/lanche/i.test(search) ? "tradicionais" : "combos"));

  useEffect(() => {
    const onSearch = (event: Event) => {
      const value = String((event as CustomEvent).detail ?? "");
      setSearch(value);
      if (value.trim()) setActiveCategory("todos");
    };
    window.addEventListener(CATALOG_SEARCH_EVENT, onSearch);
    return () => window.removeEventListener(CATALOG_SEARCH_EVENT, onSearch);
  }, []);
  useEffect(() => {
    if (activeCategory === "todos" || menuCategories.some((category) => category.id === activeCategory)) return;
    const frame=window.requestAnimationFrame(()=>setActiveCategory("todos"));
    return()=>window.cancelAnimationFrame(frame);
  }, [activeCategory, menuCategories]);
  useEffect(() => {
    const syncGuest=()=>{setGuestIdentity(readGuestIdentity());setGuestLastOrder(readGuestOrders()[0]||null)};
    syncGuest(); window.addEventListener("dfl:guest-continuity",syncGuest);
    return()=>window.removeEventListener("dfl:guest-continuity",syncGuest);
  }, []);
  useEffect(() => {
    const online=()=>setIsOnline(true), offline=()=>setIsOnline(false);
    const syncConnectivity=()=>setIsOnline(navigator.onLine);
    const onVisible=()=>{ if (document.visibilityState === "visible") syncConnectivity(); };
    syncConnectivity();
    window.addEventListener("online",online); window.addEventListener("offline",offline);
    window.addEventListener("pageshow",syncConnectivity);
    window.addEventListener("focus",syncConnectivity);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline);window.removeEventListener("pageshow",syncConnectivity);window.removeEventListener("focus",syncConnectivity);document.removeEventListener("visibilitychange",onVisible);};
  }, []);

  const promoProducts = useMemo(
    () => products
      .filter((product) => visibleCategoryIds.has(product.category) && product.disponivel !== false && typeof product.oldPrice === "number" && product.oldPrice > product.price && (product.promoPlacement === "home_showcase" || (product.promoPlacement == null && product.isSuggestion === true)))
      .sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))
      .slice(0, 6),
    [products, visibleCategoryIds],
  );

  // R104: IDs reais controlados no Admin; no legado preserva as seis ofertas comerciais existentes.
  // DC10: a vitrine so aparece depois do cardapio real E da campanha. Antes disso mostrava a lista de reserva do codigo
  // (6 ofertas, precos antigos) e depois 6 do cardapio e 9 da campanha. Limite de 5 s para nunca esconder as ofertas.
  const [campaignWaitOver,setCampaignWaitOver]=useState(false);
  useEffect(()=>{const t=window.setTimeout(()=>setCampaignWaitOver(true),5000);return()=>window.clearTimeout(t)},[]);
  const offersConfirmed=!catalogLoading&&(campaignSettled||campaignWaitOver);
  const showcaseProducts=useMemo(()=>{
    if(!offersConfirmed)return [];
    const ids=campaign?.scopes.includes("offers") ? campaign.offerProductIds : [];
    if(!ids?.length)return promoProducts;
    const indexed=new Map(products.filter(product=>product.disponivel!==false&&
      typeof product.oldPrice==="number"&&product.oldPrice>product.price&&visibleCategoryIds.has(product.category))
      .map(product=>[product.id,product]));
    return ids.map(id=>indexed.get(id)).filter((product):product is Product=>Boolean(product)).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id)).slice(0,12);
  },[campaign,products,promoProducts,visibleCategoryIds,offersConfirmed]);
  const offerKey=JSON.stringify(showcaseProducts.map(product=>product.id));
  const offerSectionVisible=activeCategory==="todos"&&!search.trim()&&showcaseProducts.length>0;
  useEffect(()=>{
    const rail=offerRail.current;
    if(!rail||showAllOffers||!offerSectionVisible){setOfferOverflow(false);setOfferIndex(0);return;}
    rail.scrollLeft=0;setOfferIndex(0);
    const measure=()=>{const hasOverflow=rail.scrollWidth>rail.clientWidth+2;setOfferOverflow(hasOverflow);if(!hasOverflow)setOfferIndex(0);};
    measure();
    const observer=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;
    observer?.observe(rail);
    for(const child of Array.from(rail.children))observer?.observe(child);
    window.addEventListener("resize",measure);
    return()=>{observer?.disconnect();window.removeEventListener("resize",measure);};
  },[offerKey,showAllOffers,offerSectionVisible]);
  // As setas partem da posição real do trilho: com várias ofertas por tela, o índice do fim não serve para voltar.
  const moveOffer=(delta:number)=>{const rail=offerRail.current;if(!rail)return;const children=Array.from(rail.children) as HTMLElement[];if(!children.length)return;const starts=children.map(el=>el.offsetLeft-children[0].offsetLeft);const max=rail.scrollWidth-rail.clientWidth;const at=rail.scrollLeft;const target=delta>0?starts.find(start=>start>at+2)??max:[...starts].reverse().find(start=>start<Math.min(at,max)-2)??0;rail.scrollTo({left:Math.min(target,max),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});};

  const editorial=(product:Product,scope:"offers"|"catalog")=>catalogSource==="hybrid"&&!catalogError&&campaign?.scopes.includes(scope)?resolveShowcaseVariant(campaign,product,campaignDate):null;
  const renderShowcaseOffer=(product:Product,promoIndex:number,expanded:boolean)=>{
    const variant=editorial(product,"offers");
    const validDiscount=typeof product.oldPrice==="number"&&Number.isFinite(product.oldPrice)&&Number.isFinite(product.price)&&product.price>=0&&product.oldPrice>product.price;
    const pct=validDiscount?Math.round((1-product.price/product.oldPrice!)*100):0;
    return <button type="button" key={`offer-${product.id}`} className={`${styles.r104OfferCard} ${expanded?styles.r104OfferCardExpanded:styles.r104OfferCardPreview}`} data-dfl-theme-surface="true"
      onClick={()=>openProduct(product)} aria-label={`Ver e personalizar ${product.name}`}>
      <div className={styles.r104OfferImage}><CatalogThumb product={expanded?product:{image:product.image}} override={variant?.image} alt={product.name} sizes={expanded?"(max-width: 699px) 100px, 140px":"(max-width: 699px) 40vw, 280px"} quality={70} priority={promoIndex === 0&&!bannerEligible}/></div>
      <div className={styles.r104OfferContent}>
        <span className={styles.r104OfferBadge} data-dfl-campaign-badge="true"><Tag size={13} strokeWidth={2} aria-hidden="true"/>{pct>0?`${pct}% de desconto`:"Oferta"}</span>
        <strong className={styles.r104OfferName} data-dfl-theme-text="true">{product.name}</strong>{variant?.title&&<span className={styles.editorialTitle}>{variant.title}</span>}{variant?.subtitle&&<span className={styles.editorialText}>{variant.subtitle}</span>}
        <div className={styles.r104OfferPrices}>{validDiscount&&<s>{money(product.oldPrice!)}</s>}<b data-dfl-theme-text="true">{money(product.price)}</b></div>
        {(validDiscount||pricePerSandwich(product,productById))&&<span className={styles.offerSavings}>{[validDiscount?`Economize ${money(product.oldPrice!-product.price)}`:"",pricePerSandwich(product,productById)??""].filter(Boolean).join(" · ")}</span>}
        <small className={styles.offerCta} data-dfl-theme-primary="true" aria-hidden="true">+</small>
      </div>
    </button>;
  };

  // V87 R1: uma indexação por render, sem filtragens/ordenações repetidas por categoria.
  const groupedProducts = useMemo(() => {
    const excludePromos=!search.trim() && activeCategory === "todos";
    const promoIds=excludePromos?new Set(showcaseProducts.map(product=>product.id)):null;
    const groups = new Map<string, Product[]>();
    for (const product of filtered) {
      if (promoIds?.has(product.id)) continue;
      const current = groups.get(product.category);
      if (current) current.push(product);
      else groups.set(product.category, [product]);
    }
    if(!relationQuery)for (const group of groups.values()) group.sort(compareCatalogProducts);
    return groups;
  }, [activeCategory, filtered, showcaseProducts, search,relationQuery]);

  // R29: favoritos e recentes consultam indice local em O(1), sem novas consultas.
  const productById = useMemo(() => new Map(products.map(product => [product.id, product])), [products]);
  const savedProducts = useMemo(() => savedProductIds
    .map((id) => productById.get(id))
    .filter((product): product is Product => Boolean(product && product.disponivel !== false && visibleCategoryIds.has(product.category))),
  [savedProductIds, productById, visibleCategoryIds]);
  const recentlyViewed = useMemo(() => recentProductIds
    .map((id) => productById.get(id))
    .filter((product): product is Product => Boolean(product && product.disponivel !== false && visibleCategoryIds.has(product.category))), [recentProductIds, productById, visibleCategoryIds]);
  const openProduct = (product: Product) => {
    if (product.disponivel === false) return;
    rememberRecentProductId(product.id);
    setRecentProductIds(readRecentProductIds());
    openModal("product-details", product);
  };

  useEffect(() => { const t = window.setTimeout(() => setNoticeReserveExpired(true), 2500); return () => window.clearTimeout(t); }, []);
  const bannerEligible = Boolean(campaign && campaign.scopes.includes("home") && !catalogLoading && !catalogError && !search.trim() && activeCategory === "todos" && campaignMatchesCatalogOffer(campaign, products));
  // Mede a altura real do banner e do aviso operacional e guarda neste aparelho (por largura de tela): na proxima visita
  // a pagina reserva exatamente esse espaco desde o primeiro desenho e o cardapio nao pula quando eles chegam.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const bucket = window.innerWidth < 700 ? "m" : "d";
        const store = JSON.parse(localStorage.getItem("dfl-reserve-v1") || "{}") as Record<string, { b?: number; n?: number }>;
        const current = store[bucket] ?? {};
        if (!catalogLoading && campaignSettled) {
          const banner = document.querySelector<HTMLElement>('[data-dfl-campaign-banner="true"]');
          current.b = banner ? Math.round(banner.getBoundingClientRect().height + 10) : 0;
        }
        if (shopStatus.confirmed === true) {
          const notice = document.querySelector<HTMLElement>('[data-dfl-operational-notice="true"]');
          current.n = notice ? Math.round(notice.getBoundingClientRect().height + 20) : 0;
        }
        store[bucket] = current;
        localStorage.setItem("dfl-reserve-v1", JSON.stringify(store));
      } catch { /* sem armazenamento: apenas nao reserva espaco */ }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [catalogLoading, campaignSettled, shopStatus.confirmed, bannerEligible, operationalNotice]);

  return (
    <div className={styles.page} data-dfl-campaign-home="true">
      <section className={styles.hero} data-dfl-theme-surface="true">
                <div className={styles.heroInner}>
          <div className={styles.heroLead}><h1 className={styles.srOnly}>O que vamos pedir hoje?</h1></div>

          <div className={styles.searchUi} onFocusCapture={() => setSearchSuggestionsOpen(true)} onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSearchSuggestionsOpen(false);
          }}>
          <label className={styles.searchBox}>
            <span aria-hidden="true"><Search size={19}/></span>
            <input ref={searchInputRef} role="combobox" aria-keyshortcuts="Control+K Meta+K" value={search} onFocus={() => setCatalogSearchFocused(true)} onBlur={() => setCatalogSearchFocused(false)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submitCatalogSearch(); } else if (event.key === "Escape") setSearchSuggestionsOpen(false); }} onChange={(event) => { setSearch(event.target.value); if (event.target.value.trim()) setActiveCategory("todos"); }} aria-autocomplete="list" aria-controls="dfl-search-preview" aria-expanded={searchSuggestionsOpen && search.trim().length >= 2} placeholder={SEARCH_PLACEHOLDER} aria-label="Buscar no cardápio" /><kbd className={styles.searchShortcut} aria-hidden="true">Ctrl K</kbd>
            {search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca"><X size={17} aria-hidden="true"/></button>}
          </label>
          {searchSuggestionsOpen && search.trim().length >= 2 && (catalogLoading || liveSearchMatches.length > 0) && (
            <section className={styles.searchPreview} id="dfl-search-preview" aria-label="Sugestões do cardápio">
              <div className={styles.searchPreviewTitle} role="status" aria-live="polite">
                <strong>{liveSearchMatches.length} {liveSearchMatches.length === 1 ? "produto encontrado" : "produtos encontrados"}</strong>
                <span>{liveSearchMatches.length ? "Toque em um produto ou veja todos os resultados" : "Tente outro nome ou ingrediente"}</span>
              </div>
              {liveSearchMatches.slice(0, 4).map(product => (
                <button className={styles.searchPreviewChoice} type="button" key={product.id} onClick={() => { setSearchSuggestionsOpen(false); searchInputRef.current?.blur(); openProduct(product); }}>
                  <span>{product.name}{liveRelationHits.has(product.id)&&<small className={styles.relationPreview}>{catalogRelationLabel(liveRelationHits.get(product.id)!).title}</small>}</span><b>{money(product.price)}</b>
                </button>
              ))}
              <button className={styles.searchPreviewAll} type="button" onClick={() => submitCatalogSearch()}>
                Ver resultados da pesquisa <span aria-hidden="true">↓</span>
              </button>
            </section>
          )}
          </div>
        </div>
      </section>

      {/* DFL-R58-ASSIST-VISIBLE: entrada editorial discreta; nao ocupa barra fixa. */}

      <div className={styles.categoryRailWrap} data-dfl-campaign-categories="true" hidden={Boolean(search.trim()) && activeCategory === "todos"}>
        <nav className={styles.categoryRail} aria-label="Categorias do cardápio">
          <button type="button" className={activeCategory === "todos" ? styles.categoryActive : styles.category} aria-current={activeCategory === "todos" ? "true" : undefined} onClick={() => setActiveCategory("todos")}>Todos</button>
          {menuCategories.map((category) => (
            <button type="button" key={category.id} className={activeCategory === category.id ? styles.categoryActive : styles.category} aria-current={activeCategory === category.id ? "true" : undefined} onClick={() => setActiveCategory(category.id)}>{category.label}</button>
          ))}
        </nav>
      </div>

      <div className={styles.content} id="dfl-family-catalog">
        <script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(restaurantSchema(!catalogLoading&&!catalogError&&catalogSource==="hybrid"?products.filter(p=>visibleCategoryIds.has(p.category)):[],shopStatus.publicSchedule,storeProfile))}}/>
        {/* CX16: o estado da loja e o aviso mais importante; vem antes de conexao/catalogo. */}
        {shopStatus.confirmed!==false&&!shopStatus.isOpen && (shopStatus.mode === "test_open" || shopStatus.mode === "force_closed" || shopStatus.source === "exception") && (
          <div className={styles.closedNotice} role="status" data-maintenance={shopStatus.mode==="test_open"}>
            <strong>{shopStatus.mode === "test_open" ? "Estamos em manutenção" : shopStatus.message || "A loja está fechada agora."}</strong>
            <span>{shopStatus.mode === "test_open" ? "Você pode explorar o cardápio, mas os pedidos e agendamentos estão temporariamente indisponíveis." : "Você ainda pode explorar o cardápio e montar seu pedido para agendamento."}</span>
          </div>
        )}
        {!search.trim() && activeCategory === "todos" && <OriginWelcome />}
        {!isOnline && <div className={styles.connectionNotice} role="status"><div><strong>Você está offline</strong><span>O que já carregou continua disponível. Para atualizar o cardápio ou enviar um pedido, reconecte.</span></div></div>}
        {catalogError && <div className={styles.catalogNotice} role="status"><div><strong>{catalogRefreshing?"Atualizando o cardápio…":"Não foi possível atualizar o cardápio"}</strong><span>Exibimos apenas o último cardápio confirmado, se disponível. Os valores e a disponibilidade precisam de nova confirmação.</span></div><DflButton variant="secondary" surface="light" disabled={catalogRefreshing} onClick={() => void reloadCatalog()}>{catalogRefreshing?"Atualizando…":"Tentar atualizar"}</DflButton></div>}
        {noticeStatus.mode === "platforms_pickup_only" && !search.trim() && activeCategory === "todos" && <div className={styles.platformSeasonalSlot}><PlatformPickupNotice compact initiallyCollapsed isOpen={noticeStatus.isOpen} schedulingAvailable={schedulingAvailable}/></div>}
        {!seedStatus && shopStatus.confirmed !== true && !noticeReserveExpired && isOnline && !search.trim() && activeCategory === "todos" && <div className={styles.noticeReserve} aria-hidden="true" data-testid="operational-notice-reserve" />}
        {isOnline&&operationalNotice&&!search.trim()&&activeCategory==="todos"&&<section className={styles.operationalNotice} role="status" data-dfl-operational-notice="true" data-kind={operationalNotice.kind}>{operationalNotice.image&&<OperationalNoticeArt key={operationalNotice.image} source={operationalNotice.image}/>}<div><strong>{operationalNotice.title}</strong><span>{operationalNotice.description}</span>{operationalNotice.support&&<small>{operationalNotice.support}</small>}</div></section>}
        {!bannerEligible && !search.trim() && activeCategory === "todos" && (catalogLoading || !campaignSettled) && <div className={styles.campaignReserve} aria-hidden="true" data-testid="campaign-banner-reserve" />}
        <VisualCampaignBanner show={bannerEligible} />
        {!search.trim() && activeCategory === "todos" && (
        <div className={styles.orderSlot}>
          {currentUser && <ActiveOrderBanner />}
          {currentUser && <LastOrderCard />}
          {!currentUser && guestLastOrder && !["Finalizado","Cancelado"].includes(normalizarStatus(guestLastOrder.status)) && <button type="button" className={styles.guestOrderCard} onClick={()=>openModal("orders")}><span>Seu pedido neste aparelho</span><strong>{publicOrderPresentation(sitePublicStage(normalizarStatus(guestLastOrder.status)),guestLastOrder.deliveryMode==="pickup"?"pickup":"delivery").title}</strong><small>{guestLastOrder.scheduledLabel ? `${guestLastOrder.scheduledLabel} · Ver detalhes do pedido` : "Ver detalhes do pedido"}</small></button>}
        </div>
        )}
        {!currentUser && guestLastOrder && !search.trim() && <CustomerExperiencePrompt />}
        {/* O acompanhamento real já é exibido por ActiveOrderBanner; histórico permanece em Meus pedidos. */}
        {activeCategory === "todos" && !search.trim() && !offersConfirmed && <div className={styles.offersReserve} aria-hidden="true" data-testid="offers-reserve" />}
        {activeCategory === "todos" && !search.trim() && showcaseProducts.length > 0 && (
          <section className={styles.promoShowcase} data-dfl-theme-surface="true" id="dfl-family-offers" data-dfl-campaign-offers="true" data-highlight={highlightOffers?"true":"false"} data-expanded={showAllOffers?"true":"false"} aria-label="Ofertas da Família">
            <div className={styles.promoShowcaseHead}>
              <h2 data-dfl-theme-text="true" data-dfl-campaign-heading="true">{(campaign?.scopes.includes("offers") && campaign.offersTitle)||"Ofertas da família"}</h2>
              <button type="button" data-dfl-campaign-expand="true" aria-expanded={showAllOffers} aria-controls="dfl-offers-products" className={styles.allOffersButton}
                onClick={()=>setShowAllOffers(value=>!value)}>{showAllOffers?"Mostrar menos":`Ver todas (${showcaseProducts.length})`}</button>
            </div>
            <div id="dfl-offers-products" ref={offerRail} onScroll={()=>{const rail=offerRail.current;if(!rail||showAllOffers)return;const children=Array.from(rail.children) as HTMLElement[];if(rail.scrollWidth>rail.clientWidth+1&&rail.scrollLeft>=rail.scrollWidth-rail.clientWidth-2){setOfferIndex(Math.max(0,children.length-1));return;}let best=0;let distance=Infinity;for(let i=0;i<children.length;i++){const d=Math.abs(children[i].offsetLeft-children[0].offsetLeft-rail.scrollLeft);if(d<distance){distance=d;best=i;}}setOfferIndex(best);}} className={showAllOffers?styles.r104OffersExpanded:styles.r104OffersPreview}>
              {showcaseProducts.map((product,index)=>renderShowcaseOffer(product,index,showAllOffers))}
            </div>
            {!showAllOffers && offerOverflow && showcaseProducts.length>1 && <div className={styles.offerPagination} aria-label="Posição das ofertas">{showcaseProducts.map((offer,i)=><button key={offer.id} type="button" aria-label={`Ver oferta ${i+1} de ${showcaseProducts.length}`} aria-current={offerIndex===i?"true":undefined} onClick={()=>{const rail=offerRail.current;const el=rail?.children[i] as HTMLElement|undefined;const first=rail?.children[0] as HTMLElement|undefined;if(rail&&el&&first)rail.scrollTo({left:el.offsetLeft-first.offsetLeft,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});}}><i/></button>)}</div>}
            {!showAllOffers && offerOverflow && showcaseProducts.length>1 && <div className={styles.offerControls}><button type="button" aria-label="Oferta anterior" disabled={offerIndex===0} onClick={()=>moveOffer(-1)}><ChevronLeft size={20} aria-hidden="true"/></button><span data-dfl-theme-muted="true" aria-live="polite">{Math.min(offerIndex+1,showcaseProducts.length)} de {showcaseProducts.length}</span><button type="button" aria-label="Próxima oferta" disabled={offerIndex>=showcaseProducts.length-1} onClick={()=>moveOffer(1)}><ChevronRight size={20} aria-hidden="true"/></button></div>}
          </section>
        )}
        {/* Perf: o esqueleto fica ABAIXO das ofertas; antes empurrava a vitrine ao sumir (CLS). */}
        {!catalogRevealed && <section className={styles.catalogSkeleton} aria-label="Carregando cardápio" aria-busy="true"><div className={styles.skeletonTitle}/><div className={styles.skeletonGrid}>{[0,1,2,3].map((item)=><div className={styles.skeletonCard} key={item}><i/><span/><b/></div>)}</div></section>}





        {!activeModal&&!assistOpen&&!search.trim()&&activeCategory==="todos"&&<CustomerPwaInvite hold={Boolean(currentUser ? baoActiveOrders.some(isPixPaymentPending) : guestLastOrder && isGuestPixPending(guestLastOrder))}/>}
        {(Boolean(search.trim()) || activeCategory !== "todos") && catalogRevealed && (
          <div id="dfl-search-results" className={styles.searchResultsAnchor}>
          {search.trim() && <div className={styles.searchModes} role="group" aria-label="Como procurar">
            <button type="button" aria-pressed="true">Produtos</button>
            <button type="button" aria-pressed="false" onClick={() => window.dispatchEvent(new CustomEvent("dfl:assist-open", { detail: { query: search.trim().slice(0, 240) } }))}>Perguntar ao Bão</button>
          </div>}
          {search.trim() && <div className={styles.searchPreferences} role="group" aria-label="Preferências">{searchPreferences(search, products).map((chip) => <button type="button" key={chip.id} aria-pressed={chip.active} onClick={() => setSearch(chip.next)}>{chip.label}</button>)}</div>}
          {suggestion && <BaoHint tone="light" onClick={() => setSearch(suggestion.query)}>Você quis dizer <b>{suggestion.label}</b>?</BaoHint>}
          {filtered.some((product) => relationHits.get(product.id)?.match === "not-listed") && <BaoNote tone="light"><p>Alergia? Confirme com a equipe antes de escolher.</p></BaoNote>}
          {restriction && filtered.length > 0 && <BaoNote tone="light"><p>{[restriction.free.length ? `${restriction.free.length} sem ${restriction.term} na composição` : "", restriction.removable.length ? `${restriction.removable.length} ${restriction.removable.length === 1 ? "deixa" : "deixam"} retirar` : ""].filter(Boolean).join(" · ")}. Alergia? Confirme com a equipe.</p></BaoNote>}
          {/* ER09: quantidade de pessoas é intenção, não nome de item. O Bão diz e oferece os dois caminhos. */}
          {readBaoPeople(search) !== null && <div className={styles.peoplePaths}>
            <BaoHint tone="light" onClick={() => window.dispatchEvent(new CustomEvent("dfl:assist-open", { detail: { query: search.trim().slice(0, 240) } }))}>Para {readBaoPeople(search) === 1 ? "1 pessoa" : `${readBaoPeople(search)} pessoas`}: <b>me ajude a escolher</b></BaoHint>
            <button type="button" onClick={() => setSearch("combo")}><span><b>Combos para compartilhar</b><small>Ver composição e quantidade</small></span><ChevronRight size={18} aria-hidden="true" /></button>
            <button type="button" onClick={() => { setSearch(""); setActiveCategory("todos"); }}><span><b>Monte sua própria combinação</b><small>Lanches individuais e bebidas</small></span><ChevronRight size={18} aria-hidden="true" /></button>
          </div>}
          <div className={styles.searchSummary} data-empty={filtered.length === 0 || undefined} role="status" aria-live="polite">
            <span><strong>{filtered.length === 0 ? "Nenhum resultado disponível" : `${filtered.length} ${filtered.length === 1 ? "resultado" : "resultados"}`}</strong>{!search.trim() && ` · ${categories.find((category) => category.id === activeCategory)?.label ?? "Todos"}`}{search.trim() && intentSearch ? ` · O Bão entendeu: ${intentSearch.understood}` : ""}</span>
            {!search.trim() && filtered.length > 0 && <button type="button" onClick={() => setActiveCategory("todos")}>Limpar</button>}
          </div>
          </div>
        )}

        {activeCategory === "todos" && !search.trim() && savedProducts.length > 0 && (
          <section className={`${styles.recentSection} ${styles.savedSection}`} aria-label="Seus produtos favoritos neste aparelho" data-dfl-favorites="true">
            <div className={styles.recentHeading}><div><span>Suas escolhas</span><h2>Favoritos</h2></div><div className={styles.savedHeadingActions}><small>{savedProducts.length} {savedProducts.length===1?"favorito":"favoritos"}</small><button type="button" aria-label="Limpar todos os favoritos" onClick={() => setClearFavoritesConfirm(true)}>Limpar</button></div></div>
            {clearFavoritesConfirm && <div className={styles.savedConfirm} role="group" aria-label="Confirmação para limpar favoritos"><span>Remover todos os favoritos deste aparelho?</span><button type="button" onClick={() => { if (clearSavedProductIds()) setClearFavoritesConfirm(false); }}>Sim, remover</button><button type="button" onClick={() => setClearFavoritesConfirm(false)}>Cancelar</button></div>}
            <div className={styles.recentRail}>
              {savedProducts.map((product) => <button type="button" key={product.id} onClick={() => openProduct(product)} aria-label={`Abrir favorito ${product.name}`}>
                <span className={styles.recentImage}><CatalogThumb product={product} alt="" sizes="68px" quality={68}/></span>
                <span className={styles.recentInfo}><strong>{product.name}</strong><b>{money(product.price)}</b>{drafted.has(product.id) && <small>Continuar do seu jeito</small>}</span>
                <span className={styles.recentArrow} aria-hidden="true">›</span>
              </button>)}
            </div>
          </section>
        )}
        {activeCategory === "todos" && !search.trim() && recentlyViewed.length > 0 && (
          <section className={styles.recentSection} aria-label="Produtos vistos nesta visita">
            <div className={styles.recentHeading}><div><h2>Vistos por você</h2></div><small>Só nesta visita</small></div>
            <div className={styles.recentRail}>
              {recentlyViewed.map((product) => (
                <button key={product.id} type="button" onClick={() => openProduct(product)} aria-label={"Voltar para " + product.name}>
                  <span className={styles.recentImage}><CatalogThumb product={product} alt="" sizes="68px" quality={68}/></span>
                  <span className={styles.recentInfo}><strong>{product.name}</strong><b>{money(product.price)}</b>{drafted.has(product.id) && <small>Continuar do seu jeito</small>}</span>
                  <span className={styles.recentArrow} aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          </section>
        )}
        {(intentSearch ? [{ id: "bao-busca", label: "Pra você" }] : categories).map((category) => {
          if (!intentSearch && activeCategory !== "todos" && activeCategory !== category.id) return null;
           // Na busca por frase a ordem é a do pedido (orçamento, pessoas, preço), sem reagrupar por categoria.
           const categoryProducts = intentSearch ? filtered : groupedProducts.get(category.id) ?? [];
          if (!categoryProducts.length) return null;
          // O que já está nas ofertas não se repete aqui; a contagem diz onde estão os outros.
          const inOffers = !intentSearch && activeCategory === "todos" && !search.trim() ? showcaseProducts.filter(p => p.category === category.id && !categoryProducts.some(c => c.id === p.id)).length : 0;

          return (
            <section className={styles.section} key={category.id} id={category.id}>
              <div className={styles.sectionHeader}>
                <div><h2>{category.label}</h2></div>
                <span className={styles.count}>{categoryProducts.length} {categoryProducts.length===1?"item":"itens"}{inOffers > 0 ? ` · mais ${inOffers} nas ofertas` : ""}</span>
              </div>
              <div className={styles.grid}>
                {categoryProducts.map((product) => {
                  const available = product.disponivel !== false;
                  const variant=available?editorial(product,"catalog"):null;
                  const hasDiscount = typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && Number.isFinite(product.price) && product.price>=0 && product.oldPrice > product.price;
                  const discount = hasDiscount ? Math.round(((product.oldPrice! - product.price) / product.oldPrice!) * 100) : 0;
                  return (
                    <article className={`${styles.card} ${!available ? styles.unavailable : ""}`} key={product.id} data-dfl-campaign-product={hasDiscount && available ? "true" : undefined} data-dfl-theme-surface="true">
                      <div className={styles.media}>
                        <CatalogThumb product={product} override={variant?.image} alt={product.name} sizes="(max-width: 560px) 37vw, (max-width: 640px) 50vw, (max-width: 1100px) 33vw, 280px" quality={72} />
                        <div className={styles.badges}>
                          {hasDiscount && available && <span className={styles.discount} data-dfl-campaign-badge="true">{`-${discount}%`}</span>}
                        </div>
                        {!available && <span className={styles.soldOut}>Indisponível</span>}
                      </div>
                      <div className={styles.cardBody}>
                        {product.isSuggestion && available && !hasDiscount && <span className={styles.suggestionLine}>Sugestão da casa</span>}
                        <h3 data-dfl-theme-text="true">{product.name}</h3>
                        {relationHits.has(product.id)&&<div className={styles.relationEvidence}><strong>{catalogRelationLabel(relationHits.get(product.id)!).title}</strong><span>{catalogRelationLabel(relationHits.get(product.id)!).detail}</span></div>}
                        {intentNotes.has(product.id)&&<div className={styles.relationEvidence}><strong>{intentNotes.get(product.id)}</strong></div>}
                        {variant?.title&&<span className={styles.editorialTitle}>{variant.title}</span>}{variant?.subtitle&&<span className={styles.editorialText}>{variant.subtitle}</span>}<p className={styles.cardDescription} data-dfl-theme-muted="true">{product.description}</p>

                        <div className={styles.cardFooter}>
                          <div className={styles.priceBlock}>
                            {hasDiscount && <span className={styles.oldPrice} data-dfl-theme-muted="true">{money(product.oldPrice!)}</span>}
                            <strong data-dfl-theme-text="true">{money(product.price)}</strong>
                            {hasDiscount&&available&&<small className={styles.catalogSavings}>Economize {money(product.oldPrice!-product.price)}</small>}
                            {pricePerLitre(product)&&<small className={styles.perLitre}>{pricePerLitre(product)}</small>}
                          </div>
                          {available?<a href={productHref(product)} className={styles.addButton} data-dfl-campaign-add="true" data-dfl-theme-primary="true" onClick={event=>{if(!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();openProduct(product);}}} aria-label={`Ver opções de ${product.name}`}>+</a>:<span className={styles.addButton} aria-hidden="true" data-unavailable="true">—</span>}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

        {!catalogLoading && catalogProducts.length === 0 && (
          <div className={styles.empty} role="status">
            <strong>O cardápio não apareceu agora.</strong>
            <span>Nenhum item publicado chegou até aqui. Tente de novo em instantes.</span>
            <button type="button" disabled={catalogRefreshing} onClick={() => void reloadCatalog()}>{catalogRefreshing ? "Atualizando…" : "Tentar novamente"}</button>
          </div>
        )}
        {!catalogLoading && catalogProducts.length > 0 && filtered.length === 0 && (
          <div className={styles.empty}>
            {/* Item em falta: o aviso do Bão já diz tudo; nada de "não achei" por cima. */}
            {!paused && <>
              {search.trim() && <SearchX size={40} strokeWidth={1.8} aria-hidden="true" />}
              <strong>{intentRecovery ? "Uai, com esse valor não deu." : search.trim() && !relationQuery ? "Não encontrei uma opção exata" : "Nenhum item encontrado."}</strong>
              <span>{intentRecovery ? "Nada no cardápio cabe nesse pedido agora." : relationQuery?"Não consegui confirmar essa composição no cardápio publicado. Confira com a equipe antes de escolher.":search.trim() ? "Nenhum produto corresponde diretamente à sua pesquisa." : "Tente outra categoria ou volte ao cardápio completo."}</span>
            </>}
            {/* Prancha ER10: o Bão diz o que não achou e oferece dois caminhos do próprio cardápio. */}
            {!paused && baoOffersSearch && <div className={styles.emptyBao}>
              <i aria-hidden="true"><Sparkles size={20} /></i>
              <div>
                <small>Bão</small>
                <p>{searchNotAProduct(search) ?? `Uai, não achei “${search.trim().slice(0, 40)}” no cardápio. Mas posso ajudar você a encontrar outra opção.`}</p>
                {emptyCategory && <button type="button" onClick={() => { setSearch(""); setActiveCategory(emptyCategory.id); }}>Ver {emptyCategory.id === "artesanais" ? "hambúrgueres artesanais" : emptyCategory.label.toLocaleLowerCase("pt-BR")}<ArrowRight size={16} aria-hidden="true" /></button>}
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("dfl:assist-open", { detail: { query: search.trim().slice(0, 240) } }))}>Me ajude a escolher outro lanche</button>
              </div>
            </div>}
            {paused && <BaoNote tone="light" headline={`${paused.name} está indisponível agora`} action={available.some(p => p.category === paused.category) ? { label: "Ver alternativas", onClick: () => { setSearch(""); setActiveCategory(paused.category); } } : undefined}><p>Posso ajudar a encontrar outro parecido.</p></BaoNote>}
            {catalogRecovery.length > 0 && <div className={styles.catalogRecoverySuggestions} aria-label="Buscas alternativas do cardápio">
              <small>Parecidos no cardápio</small>
              <div>{catalogRecovery.map(name => <button type="button" key={name} onClick={() => { setSearch(name); setActiveCategory("todos"); }}>{name}</button>)}</div>
            </div>}
            {intentRecovery && <button type="button" className={styles.recoveryMain} onClick={() => { setSearch(intentRecovery.query); setActiveCategory("todos"); }}>{intentRecovery.label}</button>}
            <button type="button" className={intentRecovery ? styles.recoveryQuiet : undefined} onClick={() => { setSearch(""); setActiveCategory("todos"); }}>Ver cardápio completo</button>
            {search.trim() && <p className={styles.emptyFoot}>Alternativas baseadas exclusivamente no catálogo disponível.</p>}
          </div>
        )}
      </div>
    </div>
  );
}

// DFL-R29-CATALOG-INDEX

// DFL-R30-HOME-INDEX
// DFL-R32-EMPTY-RECOVERY
// DFL-R33-CATALOG-SEARCH-RECOVERY
