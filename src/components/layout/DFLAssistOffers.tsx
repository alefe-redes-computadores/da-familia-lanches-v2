"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight, MessageCircle, Send, ShoppingBag } from "lucide-react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { useShopStatus } from "@/hooks/useShopStatus";
import { resolveBusinessHelp } from "@/lib/one/businessHelp";
import { useCatalog } from "@/hooks/useCatalog";
import { useCartStore } from "@/store/cart.store";
import type { Product } from "@/data/products";
import { prepareDFLRecommendationCatalog, recommendDFLProducts } from "@/lib/dflAssistRecommendations";
import { selectSmartCartSuggestions } from "@/lib/smartCart";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { resolveDFLAssistHelp, type DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { getCommercialSettings, type CommercialSettings } from "@/lib/commercialSettings";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { selectContextDecision, type ContextDecision } from "@/lib/one/contextDecision";
import { catalogDrinkPresence, isCatalogDrink } from "@/lib/one/catalogDrinkPresence";
import { baoVoice, browserVoiceMemory } from "@/lib/baoVoice";
import {
  EMPTY_BAO_CONTEXT, baoDeliveryAnswer, baoRecommendationRequest, describeBaoContext, dropFromBaoContext,
  hasBaoConstraint, isBaoGreeting, mergeBaoTurn, type BaoContext, type BaoDrop,
} from "@/lib/baoConversation";
import { DFLAssistHelpDesk, asksOfficialChannels } from "./DFLAssistHelpDesk";
import styles from "./DFLAssist.module.css";

type Props = {
  onFindProduct: (name: string) => void;
  onOpenProduct: (product: Product) => void;
  onOpenCart?: () => void;
  onOpenOrders?: () => void;
  onTour?: () => void;
};
type Turn = {
  id: number; text: string; ctx: BaoContext;
  kind: "ask" | "help" | "channels" | "greeting";
  help?: DFLHelpAnswer; voice: string;
};
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const greetingChips = ["Para 2 pessoas", "Combos", "Cadê meu pedido?", "Formas de pagamento"] as const;
const RELAX_LABEL: Record<BaoDrop, string> = { people: "", budget: "o limite de preço", comboOnly: "“só combos”", withDrink: "“com bebida”", terms: "o ingrediente", excluded: "a restrição", sort: "" };

/** Conversa do Bão: o cliente diz o que quer e o Bão separa opções do cardápio confirmado. O que já foi dito (pessoas, orçamento,
 * bebida, restrições) continua valendo nas perguntas seguintes. Nunca cria pedido, nunca altera carrinho e nunca promete preço. */
export function DFLAssistOffers({ onFindProduct, onOpenProduct, onOpenCart, onOpenOrders, onTour }: Props) {
  // Somente produtos confirmados pelo servidor: o catálogo local de reserva nunca é recomendado como se fosse atual.
  const { confirmedProducts: products, loading, error, source } = useCatalog();
  const shopStatus = useShopStatus();
  const cartItems = useCartStore((state) => state.items);
  const cartTotal = useCartStore((state) => state.getCartTotal());
  const cartUnits = useMemo(() => cartItems.reduce((total, item) => total + (item.quantity || 0), 0), [cartItems]);
  const [commercial, setCommercial] = useState<CommercialSettings | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [showAll, setShowAll] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  useEffect(() => { let alive = true; void getCommercialSettings().then((value) => { if (alive) setCommercial(value); }).catch(() => {}); return () => { alive = false; }; }, []);
  useEffect(() => { lastRef.current?.scrollIntoView({ block: "start" }); }, [turns.length]);

  const catalogReady = !loading && !error && source === "hybrid" && products.length > 0;
  const recommendationCatalog = useMemo(() => prepareDFLRecommendationCatalog(products), [products]);
  const productLookup = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const benefit = useMemo(() => projectDeliveryBenefit(commercial, cartTotal, { mode: shopStatus.mode === "platforms_pickup_only" ? "pickup" : "delivery", district: "", quoteConfirmed: false, estimate: true }),
    [commercial, cartTotal, shopStatus.mode]);

  const lastCtx = turns.length ? turns[turns.length - 1].ctx : EMPTY_BAO_CONTEXT;
  const computeResults = (ctx: BaoContext) => {
    if (!catalogReady || !hasBaoConstraint(ctx)) return [];
    let list = recommendDFLProducts(products, baoRecommendationRequest(ctx), 8, recommendationCatalog);
    // "Com bebida": só entra o que tem bebida confirmada na composição publicada — nunca por palavra no nome.
    if (ctx.withDrink) list = list.filter((offer) => !isCatalogDrink(offer.product) && catalogDrinkPresence([offer.product], productLookup) === "confirmed");
    return list;
  };
  const results = useMemo(() => turns.map((turn) => (turn.kind === "ask" ? computeResults(turn.ctx) : [])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turns, catalogReady, products, recommendationCatalog, productLookup]);

  // Continuidade do carrinho: uma única sugestão proativa, escolhida pela decisão contextual ONE (continuidade antes de economia).
  const complement = useMemo(() => catalogReady && cartUnits > 0
    ? selectSmartCartSuggestions(cartItems, products, 3).find((item) => item.kind !== "upsell") ?? null : null,
  [catalogReady, cartUnits, cartItems, products]);
  const proactive = useMemo(() => {
    const now = Date.now(), validUntil = now + 5 * 60_000;
    const candidates: ContextDecision[] = [];
    if (complement) candidates.push({ id: "bao-complement", scope: "bao-hub", reason: "continuity", presence: "suggest", relevance: 5, evidenceId: "cart", evidenceRevision: 1, validUntil, action: "read" });
    if (benefit.state === "estimate" && benefit.missing !== null && benefit.missing > 0 && cartUnits > 0) candidates.push({ id: "bao-delivery", scope: "bao-hub", reason: "economy", presence: "suggest", relevance: 4, evidenceId: "cart", evidenceRevision: 1, validUntil, action: "read" });
    return selectContextDecision(candidates, { enabled: cartUnits > 0, scope: "bao-hub", now, sensitive: false, criticalModal: false, permissions: new Set(), dismissed: new Set(), evidence: new Map([["cart", { revision: 1, revoked: false }]]) });
  }, [complement, benefit, cartUnits]);

  const addTurn = (text: string, forced?: BaoContext) => {
    const value = text.trim().slice(0, 100);
    if (!value) return;
    const id = turns.length + 1;
    const eventId = `bao-turn-${id}-${value}`;
    const help = forced ? null : resolveDFLAssistHelp(value) ?? resolveBusinessHelp(value, shopStatus) ?? baoDeliveryAnswer(value, benefit, cartUnits);
    let turn: Turn;
    if (help) turn = { id, text: value, ctx: lastCtx, kind: "help", help, voice: "" };
    else if (!forced && asksOfficialChannels(value)) turn = { id, text: value, ctx: lastCtx, kind: "channels", voice: baoVoice("discovery", "info", browserVoiceMemory(), Math.random, eventId) };
    else if (!forced && isBaoGreeting(value)) turn = { id, text: value, ctx: lastCtx, kind: "greeting", voice: "" };
    else {
      const ctx = forced ?? mergeBaoTurn(lastCtx, value);
      turn = { id, text: value, ctx, kind: "ask", voice: baoVoice("economy", "success", browserVoiceMemory(), Math.random, eventId) };
    }
    setTurns((current) => [...current, turn]); setDraft(""); setShowAll(false);
  };
  const restart = () => { setTurns([]); setDraft(""); setShowAll(false); inputRef.current?.focus(); };
  const relax = (key: BaoDrop, label: string) => addTurn(`Tirar ${label}`, dropFromBaoContext(lastCtx, key));

  const productCard = (product: Product, voice = "") => {
    const discount = typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && product.oldPrice > product.price ? product.oldPrice - product.price : 0;
    const bundle = product.bundleItems ?? [];
    // Composição só é descrita quando todos os componentes existem e estão disponíveis no catálogo confirmado.
    const composed = bundle.length > 0 && bundle.every((component) => Number.isInteger(component.quantity) && component.quantity > 0 && productLookup.get(component.productId)?.disponivel !== false && productLookup.has(component.productId));
    return <div className={styles.pick} data-photo={product.image ? "true" : "false"} key={product.id}>
      {product.image ? <div className={styles.pickImage}><CatalogImage src={product.image} alt={product.name} sizes="64px" /></div> : null}
      <div className={styles.pickCopy}>
        <strong>{product.name}</strong>
        <small>{bundle.length ? "Combo" : "Lanche ou acompanhamento"}</small>
        <b>{currency(product.price)}</b>
        {discount > 0 && <small className={styles.pickSaving}>{voice ? `${voice} · ` : ""}De {currency(product.oldPrice as number)} · economia de {currency(discount)}</small>}
      </div>
      <button type="button" className={styles.pickBtn} onClick={() => onOpenProduct(product)} aria-label={`Abrir detalhes de ${product.name}`}>{bundle.length ? "Ver combo" : "Ver lanche"}</button>
      {composed && <details className={styles.pickMore}><summary>Ver ingredientes de cada item</summary>
        <ul>{bundle.map((component, index) => {
          const item = productLookup.get(component.productId);
          return <li key={`${component.productId}-${index}`}><strong>{component.quantity}× {item?.name ?? "Item não identificado"}</strong>
            <span>{item?.detailsItems?.filter(Boolean).join(" · ") || item?.description?.trim() || "Consulte os ingredientes com a loja."}</span></li>;
        })}</ul>
        {product.includedExtras && <p className={styles.note}>Acompanha: {product.includedExtras}</p>}
        <p className={styles.note}>Confira os ingredientes e adicionais ao escolher o lanche.</p>
      </details>}
    </div>;
  };

  const renderAsk = (turn: Turn, offers: ReturnType<typeof computeResults>, isLast: boolean) => {
    const ctx = turn.ctx;
    const first = offers[0], rest = offers.slice(1, 6);
    const why = describeBaoContext(ctx);
    // Falas antigas ficam como resumo: avisos de catálogo e alternativas valem só para a pergunta atual.
    if (!isLast && (!catalogReady || !first)) return <p className={styles.why}>{hasBaoConstraint(ctx) ? `${why}.` : "Sem filtros ainda."}</p>;
    if (!hasBaoConstraint(ctx)) return <div className={styles.say}><strong>Me conta um pouco mais.</strong><p>Quantas pessoas vão comer, quanto quer gastar ou um ingrediente que você gosta.</p></div>;
    if (!catalogReady) return loading
      ? <div className={styles.say} role="status" aria-label="Carregando sugestões do cardápio"><div className={styles.skeletonLine} /><div className={styles.skeletonLine} style={{ width: "70%" }} /></div>
      : <div className={styles.say} role="status"><strong>Não consegui atualizar o cardápio agora.</strong><p>Você pode pesquisar direto no cardápio ou falar com a equipe.</p></div>;
    if (!first) {
      const options: { key: BaoDrop; label: string }[] = [];
      if (ctx.budget !== null) options.push({ key: "budget", label: RELAX_LABEL.budget });
      if (ctx.withDrink) options.push({ key: "withDrink", label: RELAX_LABEL.withDrink });
      if (ctx.comboOnly) options.push({ key: "comboOnly", label: RELAX_LABEL.comboOnly });
      if (ctx.excluded.length) options.push({ key: "excluded", label: RELAX_LABEL.excluded });
      if (ctx.terms.length) options.push({ key: "terms", label: RELAX_LABEL.terms });
      const hints = isLast && ctx.terms.length === 1 && !ctx.excluded.length && ctx.budget === null && !ctx.comboOnly ? suggestCatalogQueries(products, ctx.terms[0], 3) : [];
      return <div className={styles.say} role="status"><strong>Não encontrei opções com esse pedido.</strong><p>{why}.</p>
        {isLast && (options.length > 0 || hints.length > 0) && <div className={styles.chips} role="group" aria-label="Ajustar o pedido">
          {options.slice(0, 3).map((option) => <button type="button" className={styles.chip} key={option.key} onClick={() => relax(option.key, option.label)}>Tirar {option.label}</button>)}
          {hints.map((name) => <button type="button" className={styles.chip} key={name} onClick={() => onFindProduct(name)}>{name}</button>)}
        </div>}</div>;
    }
    const people = ctx.people;
    return <>
      <div className={styles.say} role="status"><strong>{people && people > 1 ? "Separei uma opção pra vocês!" : "Separei uma opção pra você!"}</strong><p className={styles.why}>{why}.{ctx.budget !== null ? " Valores dos produtos, sem entrega ou adicionais." : ""}</p></div>
      {isLast ? productCard(first.product, turn.voice) : <p className={styles.why}><strong>{first.product.name}</strong> · {currency(first.product.price)}</p>}
      {isLast && ctx.excluded.length > 0 && <p className={styles.safety}>Evitar: {ctx.excluded.join(", ")}. Produtos que mencionam esses ingredientes não são sugeridos, mas a ausência na descrição NÃO garante ausência no preparo ou contaminação cruzada. Confira com a equipe antes de pedir.</p>}
      {isLast && rest.length > 0 && !showAll && <button type="button" className={styles.more} aria-expanded="false" onClick={() => setShowAll(true)}>Ver mais {rest.length} {rest.length === 1 ? "opção" : "opções"}</button>}
      {isLast && showAll && <div className={styles.others}>{rest.map((offer) => productCard(offer.product))}</div>}
      {isLast && (() => {
        const chips: { label: string; text: string }[] = [];
        if (!ctx.people) chips.push({ label: "Para 2 pessoas", text: "para 2 pessoas" });
        if (ctx.budget === null) chips.push({ label: `Até R$ ${Math.max(10, Math.ceil(first.product.price / 10) * 10)}`, text: `até R$ ${Math.max(10, Math.ceil(first.product.price / 10) * 10)}` });
        if (!ctx.withDrink && offers.some((offer) => offer.product.bundleItems?.length)) chips.push({ label: "Com bebida", text: "e com bebida" });
        if (!ctx.excluded.includes("bacon")) chips.push({ label: "Sem bacon", text: "sem bacon" });
        if (!ctx.comboOnly && offers.some((offer) => !offer.product.bundleItems?.length)) chips.push({ label: "Só combos", text: "só combos" });
        if (ctx.sort !== "cheapest" && offers.length > 1) chips.push({ label: "Mais baratas", text: "mais baratas" });
        return chips.length > 0 ? <div className={styles.refine}><span>Quer refinar sua escolha?</span><div className={styles.chips}>{chips.slice(0, 3).map((chip) => <button type="button" className={styles.chip} key={chip.label} onClick={() => addTurn(chip.text)}>{chip.label}</button>)}</div></div> : null;
      })()}
    </>;
  };

  const callbacks = { onTour: () => onTour?.(), onOpenCart: () => onOpenCart?.(), onOpenOrders: () => onOpenOrders?.() };
  return <>
    <div className={styles.body} aria-label="Conversa com o Bão">
      {cartUnits > 0 && <button type="button" className={styles.bag} onClick={onOpenCart}><ShoppingBag size={19} aria-hidden="true" /><span>Sua sacola · {cartUnits === 1 ? "1 item" : `${cartUnits} itens`}</span><ChevronRight size={18} aria-hidden="true" /></button>}

      {turns.length === 0 && <>
        <div className={styles.say}><strong>O que você quer pedir hoje?</strong><p>Conte quantas pessoas, quanto quer gastar ou um ingrediente.</p></div>
        <div className={styles.chips} role="group" aria-label="Atalhos">
          {greetingChips.map((chip) => <button type="button" className={styles.chip} key={chip} onClick={() => addTurn(chip)}>{chip}</button>)}
        </div>
        {proactive?.id === "bao-complement" && complement && <div className={styles.say}><strong>Quer completar seu pedido?</strong><p>{complement.title}</p>
          <div className={styles.pick} data-photo={complement.product.image ? "true" : "false"}>{complement.product.image ? <div className={styles.pickImage}><CatalogImage src={complement.product.image} alt={complement.product.name} sizes="64px" /></div> : null}
            <div className={styles.pickCopy}><strong>{complement.product.name}</strong><b>{currency(complement.product.price)}</b></div>
            <button type="button" className={styles.pickBtn} onClick={() => onOpenProduct(complement.product)} aria-label={`Abrir detalhes de ${complement.product.name}`}>Ver</button></div></div>}
        {proactive?.id === "bao-delivery" && benefit.missing !== null && <div className={styles.say}><strong>Falta pouco para a entrega grátis</strong><p>Faltam cerca de {currency(benefit.missing)} para a estimativa de entrega grátis. O bairro informado no checkout confirma o valor.</p></div>}
      </>}

      {turns.map((turn, index) => {
        const isLast = index === turns.length - 1;
        return <div className={styles.turn} key={turn.id} ref={isLast ? lastRef : undefined}>
          <div className={styles.you}>{turn.text}</div>
          {turn.kind === "help" && <DFLAssistHelpDesk query={turn.text} answer={turn.help} {...callbacks} />}
          {turn.kind === "channels" && <DFLAssistHelpDesk query={turn.text} voice={turn.voice} {...callbacks} />}
          {turn.kind === "greeting" && <div className={styles.say}><strong>Oi! Que bão ter você por aqui.</strong><p>Me diga quantas pessoas vão comer, quanto quer gastar ou um ingrediente.</p></div>}
          {turn.kind === "ask" && renderAsk(turn, results[index] ?? [], isLast)}
        </div>;
      })}
      {turns.length > 0 && <button type="button" className={styles.restart} onClick={restart}>Começar de novo</button>}

      <div className={styles.helpRow}>
        <button type="button" onClick={() => onTour?.()}><BookOpen size={16} aria-hidden="true" />Como fazer meu pedido?</button>
        <details className={styles.team}><summary><MessageCircle size={16} aria-hidden="true" />Falar com a equipe</summary>
          <p className={styles.note}>O WhatsApp é atendimento, não confirma nem cria um pedido. Seu carrinho e seus dados não são enviados.</p>
          <a href={businessWhatsAppUrl("Olá! Preciso de ajuda para escolher ou finalizar meu pedido no site da Da Família Lanches.")} target="_blank" rel="noopener noreferrer">Abrir o WhatsApp</a>
        </details>
      </div>
    </div>
    <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); addTurn(draft); }}>
      <div className={styles.askField}><input ref={inputRef} id="dfl-assist-ingredients" type="search" autoComplete="off" maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={turns.length ? "E agora?" : "O que você procura?"} aria-label="Conte ao Bão o que você procura" enterKeyHint="send" /></div>
      <button type="submit" className={styles.send} disabled={!draft.trim()} aria-label="Enviar ao Bão"><Send size={20} aria-hidden="true" /></button>
    </form>
  </>;
}
