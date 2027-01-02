"use client";

import { LINKS } from "@/lib/environmentLinks";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { useVisualCampaign } from "@/components/layout/VisualCampaignProvider";
import { useCatalogCategories } from "@/hooks/useCatalogCategories";
import { featuredCampaignProduct } from "@/lib/visualCampaignProduct";
import { ArrowLeft, ChevronRight, Copy, Heart, MessageCircle, Share2, ShoppingBag } from "lucide-react";
import type { Product } from "@/data/products";
import { useCatalog } from "@/hooks/useCatalog";
import { resolveBundleItems, unlistedDetailsItems } from "@/lib/catalogComposition";
import { matchesProductRoute, productHref, PUBLIC_SECTION_LABELS, productPublicSection } from "@/lib/productRoutes";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { ShopStatusNotice } from "@/components/ui/ShopStatusNotice";
import { PageTopbar } from "@/components/layout/PageTopbar";
import styles from "./ProductPublicPage.module.css";

const money = (value: number) => BRL.format(value);
import { getCommercialRecommendations } from "@/lib/commercialRecommendations";
import { haptic } from "@/lib/haptics";
import { productLeadDescription } from "@/lib/productPresentation";
import { rememberRecentProductId } from "@/lib/recentProductViews";
import { readSavedProductIds, toggleSavedProductId } from "@/lib/savedProductIds";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function ProductPublicPage({ section, slug, productId }: { section: string; slug: string; productId?: string }) {
  const { products, loading,error,source } = useCatalog({ sellable: true });
  const { activeCategories } = useCatalogCategories();
  const campaign = useVisualCampaign();
  const openModal = useUIStore((state) => state.openModal);
  const cartItems = useCartStore((state) => state.items);
  const [copied, setCopied] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const shareWrapRef = useRef<HTMLDivElement>(null);
  const [shareError, setShareError] = useState(false);
  const [saved, setSaved] = useState(false);
  const primaryActionRef = useRef<HTMLButtonElement>(null);
  const [floatingBuyVisible, setFloatingBuyVisible] = useState(false);
  // O aviso de cookies fica no fim da página e a barra fixa de compra o cobriria: enquanto o aviso
  // está visível na tela, a barra se recolhe (o botão principal da página continua disponível).
  const [privacyInView, setPrivacyInView] = useState(false);
  useEffect(() => {
    const find = () => document.querySelector('aside[aria-label="Aviso de privacidade"]');
    let observer: IntersectionObserver | undefined;
    const attach = () => {
      const node = find();
      if (!node || observer || typeof IntersectionObserver === "undefined") return;
      observer = new IntersectionObserver(([entry]) => setPrivacyInView(Boolean(entry?.isIntersecting)));
      observer.observe(node);
    };
    attach();
    const mutations = new MutationObserver(() => {
      if (!find()) { observer?.disconnect(); observer = undefined; setPrivacyInView(false); } else attach();
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    return () => { observer?.disconnect(); mutations.disconnect(); };
  }, []);
  const product = useMemo(() => products.find((item) => productId ? item.id === productId : matchesProductRoute(item, section, slug)), [products, section, slug, productId]);
  const bundle = useMemo(() => product ? resolveBundleItems(product, products) : [], [product, products]);
  const extraDetails = useMemo(() => product ? unlistedDetailsItems(product, products) : [], [product, products]);
  const related = useMemo(() => product ? getCommercialRecommendations(product, products, cartItems) : [], [product, products, cartItems]);
  useEffect(() => { if (product && product.disponivel !== false) rememberRecentProductId(product.id); }, [product?.id, product?.disponivel]);
  useEffect(() => {
    const sync = () => setSaved(Boolean(product?.id && readSavedProductIds().includes(product.id)));
    sync();
    window.addEventListener("dfl:saved-products-changed", sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("dfl:saved-products-changed", sync); window.removeEventListener("storage", sync); };
  }, [product?.id]);

  // CX01: menu de compartilhar fecha com Esc ou toque fora.
  useEffect(() => {
    if (!shareMenu) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setShareMenu(false); };
    const onDown = (event: Event) => { if (shareWrapRef.current && !shareWrapRef.current.contains(event.target as Node)) setShareMenu(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [shareMenu]);

  // Apenas um observer na rota individual, habilitado no mobile; sem scroll listener.
  useEffect(() => {
    const target = primaryActionRef.current;
    if (!target || !product?.id || !("IntersectionObserver" in window) || !window.matchMedia("(max-width: 760px)").matches) return;
    const observer = new IntersectionObserver(([entry]) => setFloatingBuyVisible(!entry.isIntersecting), { threshold: 0 });
    observer.observe(target);
    return () => { observer.disconnect(); setFloatingBuyVisible(false); };
  }, [product?.id, loading]);

  if (loading) return <main className={styles.state}><strong>Abrindo o cardápio...</strong></main>;
  if(error&&!product)return <main className={styles.state}><strong>Não foi possível consultar o cardápio atualizado.</strong><Link href="/">Voltar ao cardápio</Link></main>;
  if (!product) return <main className={styles.state}><span>Item não encontrado</span><h1>Esse endereço não está mais disponível.</h1><p>O produto pode ter mudado de endereço ou saído do cardápio.</p><Link href="/">Ver cardápio completo</Link></main>;

  const available = product.disponivel === true && source==="hybrid"&&!error;
  const inCart = cartItems.filter((item) => item.id === product.id).reduce((sum, item) => sum + item.quantity, 0);
  const hasDiscount = typeof product.oldPrice === "number" && product.oldPrice > product.price;
  const featured = featuredCampaignProduct(campaign, product, products, new Set(activeCategories.map(c=>c.id)));
  const sectionLabel = PUBLIC_SECTION_LABELS[productPublicSection(product)] || product.category;
  const hasComposition = bundle.length > 0 || Boolean(product.detailsItems?.length) || Boolean(product.includedExtras);
  const leadDescription = productLeadDescription(product);
  // URL canonica, independente de PWA, dominio alternativo ou parametros de navegacao.
  const shareUrl = `${LINKS.site}${productHref(product)}`;
  const shareText = `Olha esse lanche da Da Família Lanches: ${product.name}`;
  const whatsappHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
  const nativeShareAvailable = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const toggleShareMenu = () => { haptic("step"); setShareMenu((current) => !current); };
  const nativeShare = async () => {
    haptic("step");
    try {
      await navigator.share({ title: `${product.name} | Da Família Lanches`, text: shareText, url: shareUrl });
      setShareMenu(false);
    } catch (error) {
      // Cancelar a folha nativa nao e falha; o menu continua com as demais opcoes.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  };
  const copyLink = async () => {
    setShareError(false);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("CLIPBOARD_UNAVAILABLE");
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setShareMenu(false);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setShareError(true); // exibe campo selecionavel, sem dialogo nativo intrusivo.
    }
  };

  return <main className={styles.page}>
    <PageTopbar title="Cardápio" tone="dark">
        <button type="button" className={styles.iconBtn} data-saved={saved} aria-pressed={saved} aria-label={saved ? "Remover dos favoritos" : "Salvar nos favoritos"}
          onClick={() => { haptic("step"); setSaved(toggleSavedProductId(product.id)); }}>
          <Heart size={20} fill={saved ? "currentColor" : "none"} aria-hidden="true" />
        </button>
        <div className={styles.shareWrap} ref={shareWrapRef}>
          <button type="button" className={styles.iconBtn} aria-label="Compartilhar produto" aria-haspopup="true" aria-expanded={shareMenu} onClick={toggleShareMenu}><Share2 size={19} aria-hidden="true" /></button>
          {shareMenu && <div className={styles.shareMenu} role="group" aria-label="Compartilhar produto">
            <a href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label={`Compartilhar ${product.name} pelo WhatsApp`} onClick={() => setShareMenu(false)}><MessageCircle size={18} aria-hidden="true" /> WhatsApp</a>
            <button type="button" onClick={copyLink}><Copy size={18} aria-hidden="true" /> {copied ? "Link copiado" : "Copiar link"}</button>
            {nativeShareAvailable && <button type="button" onClick={nativeShare}><Share2 size={18} aria-hidden="true" /> Mais opções</button>}
            {shareError && <input aria-label="Selecione e copie o link do produto" readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} onClick={(event) => event.currentTarget.select()} />}
          </div>}
        </div>
      </PageTopbar>
    {error&&<p role="status" className={styles.state}>Últimos dados disponíveis. Preço e disponibilidade ainda não confirmados.</p>}
    <section className={styles.hero}>
      <div className={styles.media}><CatalogImage src={product.image} alt={product.name} sizes="(max-width: 760px) calc(100vw - 20px), (max-width: 1080px) 48vw, 520px" priority quality={76} style={{ height: "auto", objectFit: "contain" }} />{!featured && hasDiscount && <b>-{Math.round(((product.oldPrice! - product.price) / product.oldPrice!) * 100)}%</b>}{!available && <span>{error?"A confirmar":"Indisponível"}</span>}</div>
      <div className={styles.summary} data-campaign-offer={featured ? "true" : undefined}>
        {featured && <span className={styles.campaignBadge}><i>{featured.label}</i>{featured.percent>0&&<b>-{featured.percent}%</b>}</span>}<span className={styles.kicker}>{featured ? "Ofertas da família" : sectionLabel}</span><h1>{product.name}</h1>{leadDescription && <p>{leadDescription}</p>}
        <div className={styles.buyRow}><div className={styles.price}>{hasDiscount && <s>{money(product.oldPrice!)}</s>}<strong>{money(product.price)}</strong>{hasDiscount && !featured && <small>Economize {money(product.oldPrice! - product.price)}</small>}</div></div>
        <button ref={primaryActionRef} type="button" className={styles.primaryAction} disabled={!available} onClick={() => { haptic("step"); openModal("product-details", product); }}><ShoppingBag size={20} strokeWidth={2} /><span>{available ? "Personalizar e adicionar" : error?"Aguardando confirmação do cardápio":"Indisponível no momento"}</span><b>{available ? money(product.price) : ""}</b></button>
        <ShopStatusNotice />
        {!available && related.length > 0 && <a className={styles.alternateAction} href="#opcoes-disponiveis">Ver outras opções disponíveis <ChevronRight size={16}/></a>}
        {inCart > 0 && <button className={styles.inCart} onClick={() => openModal("cart")}><span>{inCart} na sacola</span><b>Ver pedido <ChevronRight size={15} /></b></button>}
        {hasComposition && <section className={styles.composition}>
          <div className={styles.compositionHead}><span>{bundle.length ? "Por dentro do combo" : "Ingredientes"}</span><h2>{product.detailsTitle || `O que vem no ${product.name}?`}</h2></div>
          {bundle.length ? <div className={styles.bundle}>{bundle.map((item) => <article key={item.key} className={styles.bundleChip}><div><b>{item.quantity}×</b><strong>{item.product?.name || item.label}</strong>{item.note && <small>{item.note}</small>}</div>{item.product?.detailsItems?.length ? <ul>{item.product.detailsItems.map((detail) => <li key={detail}>{detail}</li>)}</ul> : null}</article>)}{extraDetails.map((extra) => <article key={extra.key} className={styles.bundleChip} data-testid="bundle-extra"><div><b>{extra.quantity}×</b><strong>{extra.label}</strong></div></article>)}</div> : <ul className={styles.ingredients}>{product.detailsItems?.map((item) => <li key={item}>{item}</li>)}</ul>}
          {product.includedExtras && <p className={styles.included}><b>Acompanha:</b> {product.includedExtras.replace(/^\s*acompanha(m)?:?\s+/i, "").replace(/^./, (c) => c.toUpperCase())}</p>}
        </section>}
      </div>
    </section>
    {available && floatingBuyVisible && !privacyInView && <div className={styles.floatingBuy} role="region" aria-label="Personalizar produto">
      <span><small>{product.name}</small><strong>{money(product.price)}</strong></span>
      <button type="button" onClick={() => { haptic("step"); openModal("product-details", product); }}><ShoppingBag size={17}/><b>Personalizar</b></button>
    </div>}
    {related.length > 0 && <section id="opcoes-disponiveis" className={styles.related}><div className={styles.relatedHead}><div><span>Escolhas para o seu pedido</span><h2>Complete do seu jeito</h2><p>Sem repetir o que já vem neste item ou no sua sacola.</p></div></div><div className={styles.relatedGrid}>{related.map((entry) => <Link href={productHref(entry.product)} key={entry.product.id}><CatalogImage src={entry.product.image} alt="" sizes="(max-width: 700px) 38vw, 180px" quality={68} /><span><small>{entry.eyebrow}</small><strong>{entry.product.name}</strong><em>{entry.reason}</em><b>{money(entry.product.price)} <span aria-hidden="true"><ChevronRight size={14}/></span></b></span></Link>)}</div></section>}

  </main>;
}
