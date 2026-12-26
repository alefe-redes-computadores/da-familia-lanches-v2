"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronRight, History, Lightbulb, MessageCircle, MoreHorizontal, RotateCcw, ShoppingBag, SlidersHorizontal, UtensilsCrossed, Users, Wallet, PackageCheck, ArrowUp, CircleCheck, Info } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { useShopStatus } from "@/hooks/useShopStatus";
import { resolveBusinessHelp } from "@/lib/one/businessHelp";
import { useAuthStore } from "@/store/auth.store";
import { baoKeepsHistory, setBaoKeepsHistory, useBaoMemory, useBaoMemoryStore } from "@/store/baoSession";
import type { ProductIntent } from "@/store/ui";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { parseBaoOrderQuestion, describeBaoOrders, type BaoOrderQuestion } from "@/lib/baoOrderStatus";
import { BaoOrderCardView } from "@/components/layout/DFLAssistOrder";
import { searchCatalogRelations } from "@/lib/one/catalogKnowledge";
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
import { baoOfficialFirst, baoUnknownAnswer, classifyBaoService, resolveBaoLoyalty, resolveBaoService } from "@/lib/baoService";
import { useLoyaltyRule } from "@/hooks/useLoyaltyRule";
import { sendBaoBad, sendBaoFeedback, sendBaoLearned, sendBaoOutcome, sendBaoParty, sendBaoSignal, sendBaoTopic } from "@/lib/baoSignalClient";
import { baoTopicOf } from "@/lib/baoSignals";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { baoOrderPaymentLine } from "@/lib/baoOrderStatus";
import { useBaoKnowledge } from "@/hooks/useBaoKnowledge";
import { normalizeBaoSpeech, parseBaoFollowUp, parseBaoPick } from "@/lib/baoFollowUp";
import { applyAliases, findAnswer, unknownPaymentTerm, plainTerm } from "@/lib/baoKnowledge";
import { rankCatalogProducts, conceptSearch } from "@/lib/catalogSearch";
import { baoSpeech, composeBaoAnswers, resolveBaoInstitutional, resolveBaoPrepay, isBaoPrepay, resolveBaoPaused } from "@/lib/baoExperience";
import { channelState, platformName } from "@/lib/officialChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { storeAddressLine } from "@/lib/storeProfile";
import { catalogVocabulary, correctQuery } from "@/lib/catalogLexicon";
import { BAO_FEEDBACK_REPLY, classifyBaoFeedback, feedbackKey, type BaoFeedbackKind } from "@/lib/baoFeedback";
import { baoFrame, baoOpener, baoPhrase, baoSmallTalk, DEFAULT_BAO_VOICE, type BaoFamily } from "@/lib/baoTone";
import { baoOffers, baoReason, baoAlternative, baoContents, baoAnswerLine, baoBudgetLine } from "@/lib/baoOffers";
import { catalogDrinkPresence, isCatalogDrink } from "@/lib/one/catalogDrinkPresence";
import { baoVoice, browserVoiceMemory } from "@/lib/baoVoice";
import { loadFirestore } from "@/lib/firestoreClient";
import { currentWelcomeCoupon, welcomeCouponSentence, WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import {
  baoCompareProducts, baoCompareSummary, baoCompareUnknown, baoRemovableFor, isBaoCouponQuestion, parseBaoCompareQuestion,
  EMPTY_BAO_CONTEXT, baoDeliveryAnswer, baoDeliveryEconomy, baoRecommendationRequest, describeBaoContext, describeBaoDiagnosis,
  baoContinuityNote, diagnoseBaoEmpty, dropFromBaoContext, hasBaoConstraint, isBaoDeliveryQuestion, isBaoGreeting,
  mergeBaoTurnWithKind, parseBaoIngredientQuestion, parseBaoQuantityRequest, baoQuantityAnswer, parseBaoPriceQuestion, baoPriceAnswer, baoRelationQuery, baoSubjectProducts, baoIngredientAnswer, baoIngredientList, BAO_ALLERGY_NOTE, type BaoContext, type BaoEconomy, type BaoIngredientAnswer,
  baoCompositionAnswer, baoListAnswer, baoDiscoveryFollowUps, isBaoThanks, parseBaoCompositionQuestion, parseBaoListQuestion, isBaoRanked, isBaoWhy,
} from "@/lib/baoConversation";
import { DFLAssistMine } from "./DFLAssistMine";
import { parseBaoMine, type BaoMine } from "@/lib/baoMine";
import { useVisualCampaign } from "@/components/layout/visualCampaignContext";
import { campaignMessage } from "@/lib/campaignMessages";
import { EMPTY_BAO_PLAN, plainSpeech, quoteBaoPlan, baoBuildOptions, readBaoBudget, readBaoMode, readBaoModeStatement, isBaoPerPersonQuestion, readBaoPeople, readBaoPlanTurn, type BaoAsk, type BaoPlan, type BaoPlanIntent } from "@/lib/baoPlan";
import { setPreferredDeliveryMode } from "@/lib/checkoutDraft";
import { BaoCollection, BaoCompareCards, BaoPlanCard } from "./DFLAssistPlan";
import { useBaoDistrictRates } from "@/hooks/useBaoDistrictRates";
import { matchDeliveryRate, normalizeDistrict } from "@/lib/addressIntelligence";
import { availableAddonsForProduct } from "@/lib/catalog";
import { DFLAssistHelpDesk, asksOfficialChannels } from "./DFLAssistHelpDesk";
import styles from "./DFLAssist.module.css";

type Props = {
  /** Pergunta trazida de outra superfície (busca). */
  ask?: string;
  onAsked?: () => void;
  onFindProduct: (name: string) => void;
  onOpenProduct: (product: Product, intent?: ProductIntent) => void;
  onOpenCart?: () => void;
  onOpenOrders?: () => void;
  onTour?: () => void;
  onClose?: () => void;
};
type Turn = {
  id: number; text: string; ctx: BaoContext;
  /** O que o Bão entendeu, quando difere do que foi digitado (abreviação ou "esse/ele"). */
  query?: string;
  /** Atalhos oferecidos junto da resposta (esclarecimento ou próximo passo). */
  next?: string[];
  kind: "ask" | "help" | "channels" | "greeting" | "delivery" | "ingredient" | "order" | "bag" | "compare" | "coupon" | "plan" | "price" | "fee" | "feedback" | "mode" | "mine";
  mode?: "pickup" | "delivery";
  help?: DFLHelpAnswer; econ?: BaoEconomy; ingredient?: BaoIngredientAnswer; order?: BaoOrderQuestion; voice: string; note?: string; pair?: [string, string]; feedback?: BaoFeedbackKind; mine?: BaoMine;
  /** Pedido combinado na conversa até esta fala (vale para as próximas). */
  plan?: BaoPlan; planIntent?: BaoPlanIntent; ambiguous?: BaoAsk;
  price?: { productId: string; extra: string[]; options?: string[] };
};
/** Problema com pedido já feito não vira conta de itens. */
const PLAN_STEPS_ASIDE = new Set(["cancel", "complaint", "charge_issue", "delivery_issue", "change_order", "pix_done", "catering", "no_messages"]);
const NO_TURNS: Turn[] = [];
const NO_EXPANDED: Set<number> = new Set();
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// VF56: intenções de compra da tela inicial. Cada uma vira pergunta normal da conversa (mesmo motor, mesmas fontes).
const BAO_INTENTS = [
  { label: "Pedir em família", hint: "Combos para compartilhar", ask: "Combos", tone: "warm", Icon: Users },
  { label: "Economizar", hint: "Ver as boas ofertas", ask: "Promoções", tone: "green", Icon: Wallet },
  { label: "Do meu jeito", hint: "Escolher ingredientes", ask: "", tone: "violet", Icon: SlidersHorizontal },
  { label: "Meu pedido", hint: "Acompanhar a entrega", ask: "Cadê meu pedido?", tone: "blue", Icon: PackageCheck },
] as const;

function BaoProgress({ econ }: { econ: BaoEconomy }) {
  return <div className={styles.progress}>
    <progress max={100} value={econ.percent} aria-label={`${econ.percent}% da meta estimada de entrega grátis`} />
    <div className={styles.progressLabels}><span>{currency(econ.subtotal)}</span><span>{currency(econ.threshold)}</span></div>
  </div>;
}

/** Conversa do Bão: o cliente diz o que quer e o Bão separa opções do cardápio confirmado. O que já foi dito (pessoas, orçamento,
 * bebida, restrições) continua valendo enquanto o assunto é o mesmo; intenção nova começa limpa. Nunca cria pedido, nunca altera
 * o carrinho e nunca promete preço ou economia que o cardápio e as regras publicadas não sustentem. */
export function DFLAssistOffers({ onFindProduct, onOpenProduct, onOpenCart, onOpenOrders, onTour, onClose, ask, onAsked }: Props) {
  const campaign = useVisualCampaign();
  // Somente produtos confirmados pelo servidor: o catálogo local de reserva nunca é recomendado como se fosse atual.
  const { addons, confirmedProducts: products, products: listed, loading, error, source, relationIndex } = useCatalog({ withRelations: true });
  const shopStatus = useShopStatus();
  const paymentFacts = usePaymentFacts();
  const loyaltyRule = useLoyaltyRule();
  const knowledge = useBaoKnowledge();
  // Resposta escrita pelo administrador: relida a cada desenho, então desligar vale também na conversa retomada.
  const taughtAnswer = (text: string): DFLHelpAnswer | null => {
    const found = findAnswer(text, knowledge);
    return found ? { topic: "human", title: "Sobre isso", guidance: found.answer, action: "human", actionLabel: "Falar com a equipe", taught: true } : null;
  };
  const cartItems = useCartStore((state) => state.items);
  const cartTotal = useCartStore((state) => state.getCartTotal());
  // Ao abrir um item, guardo como estava a sacola: na volta, o Bão confirma o que foi adicionado (sem repetir se nada mudou).
  const openProduct = (product: Product, intent?: ProductIntent) => {
    useBaoMemoryStore.getState().set("bagMark", Object.fromEntries(useCartStore.getState().items.map((item) => [item.cartId, item.quantity || 0])));
    onOpenProduct(product, intent);
  };
  const cartUnits = useMemo(() => cartItems.reduce((total, item) => total + (item.quantity || 0), 0), [cartItems]);
  const [commercial, setCommercial] = useState<CommercialSettings | null>(null);
  const user = useAuthStore((state) => state.currentUser);
  const authLoading = useAuthStore((state) => state.loading);
  // Pedidos da conta só são consultados depois que o cliente pergunta por eles (sem leitura desnecessária ao abrir o Bão).
  const storeProfile = useStoreProfile();
  const officialChannels = useOfficialChannels();
  const [ordersAsked, setOrdersAsked] = useBaoMemory<boolean>("ordersAsked", false);
  const customerOrders = useCustomerOrders(ordersAsked ? user : null);
  const [turns, setTurns] = useBaoMemory<Turn[]>("turns", NO_TURNS);
  // Texto digitado e posição de leitura fazem parte da conversa: voltam ao reabrir.
  const [draft, setDraft] = useBaoMemory<string>("draft", "");
  const [showAll, setShowAll] = useBaoMemory<boolean>("showAll", false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [expandedAnswers, setExpandedAnswers] = useBaoMemory<Set<number>>("expanded", NO_EXPANDED);
  useEffect(() => {
    const mark = useBaoMemoryStore.getState().values.bagMark as Record<string, number> | undefined;
    if (!mark) return;
    useBaoMemoryStore.getState().set("bagMark", undefined);
    const added = useCartStore.getState().items.map((item) => ({ name: item.name, units: (item.quantity || 0) - (mark[item.cartId] ?? 0) })).filter((entry) => entry.units > 0);
    if (!added.length) return;
    const names = added.map((entry) => `${entry.units > 1 ? `${entry.units}× ` : ""}${entry.name}`);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0];
    setTurns((current) => [...current, { id: (current[current.length - 1]?.id ?? 0) + 1, text: "", ctx: (current[current.length - 1]?.ctx ?? EMPTY_BAO_CONTEXT), kind: "bag", voice: "", note: `Adicionei à sua sacola: ${list}.` }]);
  // Só na volta para a conversa.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Cupom público de boas-vindas: consultado só quando o cliente pergunta; sem cupom válido, nada é prometido.
  const askedCoupon = turns.some((turn) => turn.kind === "coupon");
  const [welcome, setWelcome] = useState<{ code: string; sentence: string } | null | undefined>(undefined);
  useEffect(() => {
    if (!askedCoupon) return;
    let alive = true;
    void loadFirestore().then(async ({ fs: { doc, getDoc }, db }) => {
      const snap = await getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE));
      const rules = currentWelcomeCoupon(snap.exists() ? snap.data() : null);
      if (alive) setWelcome(rules ? { code: rules.code, sentence: welcomeCouponSentence(rules) } : null);
    }).catch(() => { if (alive) setWelcome(null); });
    return () => { alive = false; };
  }, [askedCoupon]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  useEffect(() => { let alive = true; void getCommercialSettings().then((value) => { if (alive) setCommercial(value); }).catch(() => {}); return () => { alive = false; }; }, []);

  const catalogReady = !loading && !error && source === "hybrid" && products.length > 0;
  // Ao voltar, a leitura continua onde estava; só mensagem nova leva ao fim.
  const [savedScroll] = useState(() => useBaoMemoryStore.getState().values.scroll as { top: number; count: number } | undefined);
  const restoreTop = useRef(savedScroll && savedScroll.count === turns.length ? savedScroll.top : null);
  const seenTurns = useRef(restoreTop.current === null ? -1 : turns.length);
  useLayoutEffect(() => {
    if (turns.length !== seenTurns.current) { seenTurns.current = turns.length; restoreTop.current = null; lastRef.current?.scrollIntoView({ block: "start" }); return; }
    if (restoreTop.current !== null && bodyRef.current) bodyRef.current.scrollTop = restoreTop.current;
  }, [turns.length, catalogReady]);
  const scrollTimer = useRef(0);
  const rememberScroll = () => {
    window.clearTimeout(scrollTimer.current);
    scrollTimer.current = window.setTimeout(() => { if (bodyRef.current) useBaoMemoryStore.getState().set("scroll", { top: bodyRef.current.scrollTop, count: seenTurns.current }); }, 150);
  };
  useLayoutEffect(() => {
    const body = bodyRef.current;
    return () => { window.clearTimeout(scrollTimer.current); if (body && useBaoMemoryStore.getState().values.turns) useBaoMemoryStore.getState().set("scroll", { top: body.scrollTop, count: seenTurns.current }); };
  }, []);
  // Campo cresce com o texto, até quatro linhas.
  useLayoutEffect(() => { const field = inputRef.current; if (!field) return; field.style.height = "auto"; field.style.height = `${Math.min(field.scrollHeight + 2, 112)}px`; }, [draft]);
  const recommendationCatalog = useMemo(() => prepareDFLRecommendationCatalog(products), [products]);
  const productLookup = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const benefit = useMemo(() => projectDeliveryBenefit(commercial, cartTotal, { mode: shopStatus.mode === "platforms_pickup_only" ? "pickup" : "delivery", district: "", quoteConfirmed: false, estimate: true }),
    [commercial, cartTotal, shopStatus.mode]);

  const lastCtx = turns.length ? turns[turns.length - 1].ctx : EMPTY_BAO_CONTEXT;
  const computeResults = (ctx: BaoContext) => {
    if (!catalogReady || !hasBaoConstraint(ctx)) return [];
    return baoOffers(ctx, products, productLookup, recommendationCatalog);
  };
  const results = useMemo(() => turns.map((turn) => (turn.kind === "ask" ? computeResults(turn.ctx) : [])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [turns, catalogReady, products, recommendationCatalog, productLookup]);

  // Continuidade do carrinho: complementos relevantes (módulo único do carrinho), nunca promoções de upsell.
  const complements = useMemo(() => catalogReady && cartUnits > 0
    ? selectSmartCartSuggestions(cartItems, products, 6).filter((item) => item.kind !== "upsell") : [],
  [catalogReady, cartUnits, cartItems, products]);
  const economy = useMemo(() => baoDeliveryEconomy(benefit, cartTotal, complements.map((item) => ({ productId: item.product.id, name: item.product.name, price: item.product.price })), benefit.fee),
    [benefit, cartTotal, complements]);
  // Uma única sugestão proativa, pela decisão contextual ONE (continuidade antes de economia). Economia só quando já está perto da meta.
  const proactive = useMemo(() => {
    const now = Date.now(), validUntil = now + 5 * 60_000;
    const candidates: ContextDecision[] = [];
    if (complements[0]) candidates.push({ id: "bao-complement", scope: "bao-hub", reason: "continuity", presence: "suggest", relevance: 5, evidenceId: "cart", evidenceRevision: 1, validUntil, action: "read" });
    if (economy && !economy.reached && economy.percent >= 60) candidates.push({ id: "bao-delivery", scope: "bao-hub", reason: "economy", presence: "suggest", relevance: 4, evidenceId: "cart", evidenceRevision: 1, validUntil, action: "read" });
    return selectContextDecision(candidates, { enabled: cartUnits > 0, scope: "bao-hub", now, sensitive: false, criticalModal: false, permissions: new Set(), dismissed: new Set(), evidence: new Map([["cart", { revision: 1, revoked: false }]]) });
  }, [complements, economy, cartUnits]);

  const ingredientFor = (question: NonNullable<ReturnType<typeof parseBaoIngredientQuestion>>) => {
      const subjectProducts = question.scope === "produto" ? baoSubjectProducts(products, question.subject) : [];
      const found = relationIndex.length ? searchCatalogRelations(relationIndex, baoRelationQuery(question)) : [];
      // Pergunta sobre um item responde só sobre esse item (a busca por nome também alcança combos que o citam).
      const hits = question.scope === "produto" && subjectProducts.length ? found.filter((hit) => subjectProducts.some((product) => product.id === hit.id)) : found;
      const ingredient = baoIngredientAnswer(question, hits, { ready: catalogReady && relationIndex.length > 0, nameOf: (id) => productLookup.get(id)?.name, singleId: subjectProducts.length === 1 ? subjectProducts[0].id : undefined,
        subjectMatches: question.scope === "produto" ? subjectProducts.length : 1, subjectName: subjectProducts[0]?.name, subjectIngredients: subjectProducts.length === 1 ? baoIngredientList(subjectProducts[0]) : [], subjectComplete: subjectProducts.length === 1 && subjectProducts[0].ingredientsComplete === true, subjectNoRemovals: subjectProducts.length === 1 && subjectProducts[0].noRemovalsAllowed === true });
      return ingredient;
  };
  /** Conversa guardada não congela fatos: preço, pagamento, horário e endereço são relidos das autoridades de agora. */
  // Só quando há um único pedido aberto já lido: a resposta e a equipe recebem o contexto sem o cliente repetir.
  // Pedido pelo número ou cancelado mora no histórico: carrega só quando é perguntado.
  const needsHistory = turns.some((turn) => Boolean(turn.order?.code || turn.order?.cancelled || turn.order?.kind === "details"));
  const { loadMore, historyReady } = customerOrders;
  useEffect(() => { if (needsHistory && user && !historyReady) void loadMore(); }, [needsHistory, user, historyReady, loadMore]);
  const openOrder = customerOrders.activeOrders.length === 1 ? customerOrders.activeOrders[0] : null;
  /** Uma pergunta: o que o administrador ensinou, depois cadastros vigentes, depois orientação permanente. */
  /** Cadastro oficial antes do que foi ensinado à mão; o ensinamento cobre o que não tem cadastro. */
  const serviceAnswer = (text: string) => {
    const said = baoSpeech(text), address = storeAddressLine(storeProfile);
    const official = () => resolveBaoService(said, { address, reference: storeProfile.reference, pickupOnly: shopStatus.confirmed === true && shopStatus.mode === "platforms_pickup_only",
      platforms: officialChannels.flatMap((c) => c.kind === "platform" && c.url && channelState(c) === "enabled" ? [{ name: platformName(c.label), label: c.label, url: c.url }] : []) }, paymentFacts);
    return baoOfficialFirst(said, { address: Boolean(address), deliveryTime: Boolean(paymentFacts?.deliveryTime) }) ? official() : taughtAnswer(text) ?? official();
  };
  const factualAnswer = (text: string): DFLHelpAnswer | null => resolveBaoLoyalty(baoSpeech(text), loyaltyRule) ?? resolveBaoPrepay(text, paymentFacts, openOrder ? { code: String(openOrder.id ?? "").slice(-6).toUpperCase(), payment: baoOrderPaymentLine(openOrder) } : null)
    ?? (catalogReady ? resolveBaoPaused(text, listed) : null)
    ?? resolveBaoInstitutional(text, storeProfile, officialChannels)
    ?? serviceAnswer(text);
  const guidedAnswer = (text: string) => factualAnswer(text) ?? resolveDFLAssistHelp(baoSpeech(text)) ?? resolveBusinessHelp(baoSpeech(text), shopStatus);
  const liveHelp = (turn: Turn) => (turn.help?.taught ? taughtAnswer(turn.text) ?? baoUnknownAnswer(null) : null)
    ?? composeBaoAnswers(turn.text, guidedAnswer) ?? (isBaoDeliveryQuestion(turn.text) ? baoDeliveryAnswer(turn.text, benefit, cartUnits) : null) ?? turn.help;
  const [rated, setRated] = useState<string | number | null>(null);
  const rate = (id: string | number, outcome: "helped" | "not_helped") => { setRated(id); sendBaoOutcome(outcome); if (outcome === "not_helped") sendBaoBad(baoTopicOf(turns.find((turn) => turn.id === id)?.text ?? "")); };
  const liveIngredient = (turn: Turn) => {
    if (!catalogReady) return turn.ingredient;
    const said = turn.query ?? turn.text;
    const listKind = parseBaoListQuestion(said);
    if (listKind) return baoListAnswer(listKind, products, campaign);
    const composition = parseBaoCompositionQuestion(said);
    if (composition) { const found = baoSubjectProducts(products, composition); if (found.length) return baoCompositionAnswer(found); }
    const priceSubject = parseBaoPriceQuestion(said);
    if (priceSubject) { const found = baoSubjectProducts(products, priceSubject); return found.length ? baoPriceAnswer(found) : turn.ingredient; }
    const question = parseBaoQuantityRequest(said) ? null : parseBaoIngredientQuestion(said);
    return question ? ingredientFor(question) : turn.ingredient;
  };
  /** Itens da resposta mais recente: é a eles que "esse", "ele" e "sim" se referem. */
  const shownProducts = (): Product[] => {
    for (let index = turns.length - 1; index >= 0; index--) {
      const turn = turns[index];
      if (turn.kind === "ask") return (results[index] ?? []).slice(0, 1).map((offer) => offer.product);
      if (turn.kind === "compare" && turn.pair) return turn.pair.map((id) => productLookup.get(id)).filter((product): product is Product => Boolean(product));
      if (turn.kind === "ingredient") { const answer = liveIngredient(turn); return (answer?.rows ?? []).map((row) => productLookup.get(row.id)).filter((product): product is Product => Boolean(product)); }
      if (turn.kind === "plan") return (turn.ambiguous?.options ?? turn.plan?.lines.map((line) => line.productId) ?? []).map((id) => productLookup.get(id)).filter((product): product is Product => Boolean(product));
      if (turn.kind !== "greeting") return [];
    }
    return [];
  };
  const addTurn = (text: string, forced?: BaoContext) => {
    const typed = text.trim().slice(0, 240);
    if (!typed) return;
    let value = applyAliases(forced ? typed : normalizeBaoSpeech(typed), knowledge);
    // Erro de digitação em nome de ingrediente ou item ("franco" → "frango"), só quando a palavra não existe no cardápio.
    if (!forced && catalogReady) value = value.replace(/\b(com|sem|de)\s+(\p{L}{4,})/giu, (all: string, link: string, word: string) => `${link} ${correctQuery(word, products).query}`);
    const id = (turns[turns.length - 1]?.id ?? 0) + 1;
    const eventId = `bao-turn-${id}-${value}`;
    let turn: Turn;
    const commit = (made: Turn) => { const next = made.plan || !made.id ? made : { ...made, plan: [...turns].reverse().find((item) => item.plan)?.plan }; const missed = next.kind === "help" && next.help?.action === "human" && !next.help.taught; const said = ` ${plainTerm(typed)} `; for (const lesson of [...(knowledge?.aliases ?? []).filter((item) => item.active && said.includes(` ${item.term} `)), ...(next.kind === "help" && next.help?.taught ? [findAnswer(next.text, knowledge)] : [])]) if (lesson) sendBaoLearned(lesson.term, !missed); sendBaoTopic(baoTopicOf(next.text), next.kind === "help" && next.help?.action === "human"); if (next.kind === "ask") sendBaoParty(next.ctx.people); setTurns((current) => [...current, next]); setDraft(""); setShowAll(false); setHelpOpen(false); };
    const view = (rows: Product[], text: string, extra?: Partial<Turn>) => commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "ingredient", query: value,
      ingredient: { text, rows: rows.map((product) => ({ id: product.id, name: product.name, action: "Ver", kind: "view" as const })) }, ...extra });
    const guide = (lead: string, next: string[]) => commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "greeting", note: lead, next });
    // O pedido da conversa vem antes de qualquer busca: quantidades, correções e contas valem sobre o que já foi dito.
    const lastPlan = [...turns].reverse().find((item) => item.plan)?.plan ?? EMPTY_BAO_PLAN;
    // Perguntas sobre a própria pessoa ou a agenda publicada vêm antes de preço e busca.
    const mine = forced ? null : parseBaoMine(typed);
    if (mine) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "mine", mine }); }
    if (!forced && catalogReady && !PLAN_STEPS_ASIDE.has(classifyBaoService(value) ?? "") && !parseBaoOrderQuestion(value)) {
      const read = readBaoPlanTurn(lastPlan, value, products, shownProducts().map((product) => product.id), ["plan", "compare", "price"].includes(turns[turns.length - 1]?.kind ?? ""));
      if (read.intent === "price" && read.price) {
        sendBaoOutcome("answered");
        return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "price", price: read.price, plan: read.plan });
      }
      if (read.intent === "compare" && read.compare) {
        const found = read.compare.map((productId) => productLookup.get(productId)).filter((product): product is Product => Boolean(product));
        if (found.length >= 2) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "compare", pair: [found[0].id, found[1].id], plan: read.plan }); }
      } else if (read.intent && read.intent !== "price" && (read.plan.lines.length || read.ambiguous)) {
        sendBaoOutcome("answered");
        return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "plan", plan: read.plan, planIntent: read.intent, ambiguous: read.ambiguous });
      }
    }
    // "Quanto fica por pessoa?" depois de uma sugestão (sem pedido montado): divide o primeiro item mostrado.
    // "Qual combo sai mais barato por pessoa?" é escolha no cardápio, não a divisão do que já foi mostrado.
    if (!forced && isBaoPerPersonQuestion(value) && !isBaoRanked(value)) {
      const first = shownProducts()[0];
      if (first) {
        sendBaoOutcome("answered");
        return lastCtx.people && lastCtx.people > 1
          ? guide(`Considerando o ${first.name}, de ${currency(first.price)}: cerca de ${currency(first.price / lastCtx.people)} por pessoa, para ${lastCtx.people}. Antes de adicionais e da taxa de entrega.`, ["Ver lanches", "Combos"])
          : guide(`Para dividir o ${first.name}, de ${currency(first.price)}, me diga quantas pessoas são.`, ["Somos 2 pessoas", "Somos 3 pessoas", "Somos 4 pessoas"]);
      }
    }
    // "Esquece a entrega, vou buscar": mudança de modalidade, não busca. Nada muda sem o toque do cliente (ER11).
    const switched = forced ? null : readBaoModeStatement(value);
    if (switched && !(switched === "delivery" && shopStatus.confirmed === true && shopStatus.mode === "platforms_pickup_only")) {
      sendBaoOutcome("answered");
      return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "mode", mode: switched });
    }
    // Elogio, sugestão ou reclamação: responde como gente e conta só o tipo (ER24/25).
    const heard = forced ? null : classifyBaoFeedback(typed, products.map((product) => product.name));
    if (heard) {
      sendBaoFeedback(feedbackKey(heard)); sendBaoOutcome("answered");
      return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "feedback", note: BAO_FEEDBACK_REPLY[heard.kind], feedback: heard.kind });
    }
    // Continuação da conversa antes de qualquer busca: "esse", "quanto é", "sim", "não", "tira o limite", "não sei o que pedir".
    const follow = forced ? null : parseBaoFollowUp(value);
    if (follow) {
      const shown = shownProducts();
      if (follow.type === "referent") {
        if (!shown.length) return guide("De qual item você quer saber? Me diga o nome ou escolha por onde começar.", ["Ver lanches", "Combos", "Promoções"]);
        if (shown.length > 1) return guide("Qual deles?", shown.slice(0, 4).map((product) => follow.ask === "price" ? `Quanto custa ${product.name}` : follow.ask === "ingredient" ? `${product.name} tem ${follow.term}` : follow.ask === "composition" ? `O que vem no ${product.name}` : `Quero o ${product.name}`));
        const item = shown[0];
        if (follow.ask === "take") return view([item], `Boa escolha! Toque no ${item.name} para montar do seu jeito.`);
        value = follow.ask === "price" ? `quanto custa ${item.name}` : follow.ask === "composition" ? `o que vem no ${item.name}` : `${item.name} tem ${follow.term}`;
      } else if (follow.type === "dropBudget") {
        const ctx = dropFromBaoContext(lastCtx, "budget");
        return commit({ id, text: typed, ctx, voice: "", kind: "ask", note: lastCtx.budget !== null ? "Tirei o limite de valor." : undefined });
      } else if (follow.type === "expensive") {
        const pool = (shown.length > 1 ? [...shown] : computeResults(lastCtx).map((offer) => offer.product)).sort((a, b) => b.price - a.price).slice(0, 4);
        if (pool.length) return view(pool, "Do mais caro para o mais barato, dentro do que você pediu:");
        return guide("Mais caro dentro de quê? Me diga o que você procura.", ["Combos", "Ver lanches"]);
      } else if (follow.type === "yes") {
        if (shown.length === 1) return view(shown, `Fechado! Toque no ${shown[0].name} para colocar na sacola.`);
        if (shown.length > 1) return guide("Qual deles você quer?", shown.slice(0, 4).map((product) => `Quero o ${product.name}`));
        return guide("Show! Para eu separar certinho, quantas pessoas vão comer?", ["Para 1 pessoa", "Para 2 pessoas", "Para 4 pessoas"]);
      } else if (follow.type === "no") {
        return guide("Sem problema. O que quer ver agora?", [...(shown.length ? ["Mais baratas"] : ["Ver lanches"]), "Combos", "Falar com atendente"]);
      } else if (follow.type === "lost" && readBaoPeople(value) === null && readBaoBudget(value) === null) {
        return guide("Deixa comigo. Quantas pessoas vão comer? Ou veja direto o que está saindo mais em conta.", ["Para 1 pessoa", "Para 2 pessoas", "Para 4 pessoas", "Promoções"]);
      }
    }
    const base = { id, text: typed, ctx: lastCtx, voice: "", ...(value !== typed ? { query: value } : {}) };
    if (!forced && classifyBaoService(value) === "delivery_time" && readBaoMode(value) === "pickup" && !parseBaoOrderQuestion(value)?.code)
      return guide("Para retirada, não tenho um horário confirmado antes do pedido. Depois de pedir, o andamento mostra quando estiver pronto no balcão.", ["Ver lanches", "Onde fica a loja?"]);
    if (!forced && classifyBaoService(value) === "delivery_fee" && !(shopStatus.confirmed === true && shopStatus.mode === "platforms_pickup_only")) { sendBaoOutcome("answered"); return commit({ ...base, kind: "fee" }); }
    // "quero o Uai" ou só o nome de um item ("coca"): mostra o item, sem transformar o nome em ingrediente.
    if (!forced && catalogReady) {
      const picked = parseBaoPick(value);
      const exact = picked ? baoSubjectProducts(products, picked) : [];
      if (exact.length === 1 && exact[0].name.toLowerCase().includes(picked!.toLowerCase())) return view(exact, `Boa escolha! ${exact[0].name} sai por ${currency(exact[0].price)}.`);
      const drinks = value.split(/\s+/).length <= 3 ? baoSubjectProducts(products.filter((product) => product.disponivel !== false && isCatalogDrink(product)), value) : [];
      if (drinks.length) return view(drinks.slice(0, 6), drinks.length === 1 ? "Tenho esta:" : "Tenho estas:");
    }
    // Sem conta não há como consultar pedido nem pagamento: explica a limitação e leva ao lugar certo.
    const guestAsk = !forced && (!user || authLoading) ? parseBaoOrderQuestion(value) : null;
    if (guestAsk?.code || guestAsk?.cancelled) return guide("Para ver esse pedido e o motivo, entre na sua conta. Os pedidos feitos sem conta ficam em Meus Pedidos neste aparelho.", ["Ver lanches", "Falar com atendente"]);
    const guestOrderNote = !forced && (!user || authLoading) && parseBaoOrderQuestion(value) ? "Para eu acompanhar seu pedido e seu pagamento por aqui, entre na sua conta. Sem entrar, só consigo te levar até Meus Pedidos." : undefined;
    const delivery = !forced && isBaoDeliveryQuestion(value);
    // Pedido de ajuda ou pós-venda vem antes de virar busca. Pergunta sobre o próprio pedido, com conta, continua ao vivo.
    const liveOrder = !forced && user && !authLoading ? parseBaoOrderQuestion(value) : null;
    const service = forced || delivery || liveOrder ? null : composeBaoAnswers(value, factualAnswer);
    if (user && isBaoPrepay(value)) setOrdersAsked(true);
    const unknownPayment = service?.taught ? null : unknownPaymentTerm(value, paymentFacts);
    if (unknownPayment) sendBaoSignal("unanswered", unknownPayment);
    // "2 X-Burger": só vale quando o nome aponta para um item do cardápio; senão segue a conversa normal.
    const quantityRequest = forced || delivery || service ? null : parseBaoQuantityRequest(value);
    const quantityProducts = quantityRequest ? baoSubjectProducts(products, quantityRequest.subject) : [];
    const quantityPick = quantityRequest && quantityProducts.length === 1 && catalogReady ? { request: quantityRequest, product: quantityProducts[0] } : null;
    // Preço sai do cardápio confirmado; sem ele, segue a conversa (que avisa que não atualizou).
    const priceSubject = forced || delivery || service || quantityPick || !catalogReady ? null : parseBaoPriceQuestion(value);
    const priced = priceSubject ? baoSubjectProducts(products, priceSubject) : [];
    // "O que vem no X?": só quando X é um item do cardápio; senão segue a conversa normal.
    const compositionName = forced || delivery || service || quantityPick || priceSubject || !catalogReady ? null : parseBaoCompositionQuestion(value);
    const composition = compositionName ? baoSubjectProducts(products, compositionName) : [];
    // Pedido com preço, valor ou pessoas é escolha composta: passa pelo motor com todas as condições juntas.
    const listKind = forced || delivery || service || !catalogReady || isBaoRanked(value) ? null : parseBaoListQuestion(value);
    // Pergunta sobre ingrediente é consulta: responde com a composição publicada e não mexe no que já foi pedido.
    const asksIngredient = forced || delivery || service || quantityPick || priceSubject || composition.length ? null : parseBaoIngredientQuestion(value);
    const question = asksIngredient && asksIngredient.scope !== "produto" && isBaoRanked(value) ? null : asksIngredient;
    const orderQuestion = question ? null : liveOrder;
    // Comparação só quando os dois nomes apontam, cada um, para um item do cardápio.
    const compare = forced || delivery || service || quantityPick || priceSubject || composition.length || question || orderQuestion || !catalogReady ? null : parseBaoCompareQuestion(value);
    const compared = compare?.map((name) => baoSubjectProducts(products, name));
    const pair = compared?.every((found) => found.length === 1) && compared[0][0].id !== compared[1][0].id ? [compared[0][0].id, compared[1][0].id] as [string, string] : null;
    const unmatched = compare && !pair ? compare : null;
    const help = forced || delivery || listKind || quantityPick || priceSubject || composition.length || question || orderQuestion || pair || unmatched ? null : service ?? composeBaoAnswers(value, guidedAnswer);
    if (delivery) {
      if (cartUnits > 0 && economy) turn = { ...base, kind: "delivery", econ: economy };
      else turn = { ...base, kind: "help", help: baoDeliveryAnswer(value, benefit, cartUnits) ?? undefined };
    } else if (quantityPick) {
      turn = { ...base, kind: "ingredient", ingredient: baoQuantityAnswer(quantityPick.request, quantityPick.product) };
    } else if (priceSubject) {
      turn = priced.length ? { ...base, kind: "ingredient", ingredient: baoPriceAnswer(priced) } : { ...base, kind: "help", help: baoUnknownAnswer(priceSubject) };
      if (!priced.length) sendBaoSignal("unanswered", priceSubject);
      sendBaoOutcome(priced.length ? "answered" : "unknown");
    } else if (listKind) {
      turn = { ...base, kind: "ingredient", ingredient: baoListAnswer(listKind, products, campaign), ctx: mergeBaoTurnWithKind(lastCtx, value).ctx };
      sendBaoOutcome("answered");
    } else if (composition.length) {
      turn = { ...base, kind: "ingredient", ingredient: baoCompositionAnswer(composition) };
      sendBaoOutcome("answered");
    } else if (orderQuestion) {
      setOrdersAsked(true);
      turn = { ...base, kind: "order", order: orderQuestion };
    } else if (question) {
      turn = { ...base, kind: "ingredient", ingredient: ingredientFor(question), ...(question.scope === "produto" ? {} : { ctx: mergeBaoTurnWithKind(lastCtx, value).ctx }) };
    } else if (pair) {
      const merged = mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT, value).ctx;
      turn = { ...base, kind: "compare", pair, ctx: { ...lastCtx, excluded: [...new Set([...lastCtx.excluded, ...merged.excluded])] } };
    } else if (unmatched) {
      const excluded = [...new Set([...lastCtx.excluded, ...mergeBaoTurnWithKind(EMPTY_BAO_CONTEXT, value).ctx.excluded])];
      const similar = unmatched.map((name) => { const exact = baoSubjectProducts(products, name); return exact.length ? exact : rankCatalogProducts(products, name); });
      turn = { ...base, kind: "ingredient", ingredient: baoCompareUnknown(unmatched, similar, excluded), ctx: { ...lastCtx, excluded } };
    }
    else if (!forced && isBaoCouponQuestion(value) && !help) turn = { ...base, kind: "coupon" };
    else if (help) { turn = { ...base, kind: "help", help, note: guestOrderNote }; sendBaoOutcome(unknownPayment ? "unknown" : help.action === "human" ? "handoff" : "answered"); }
    else if (!forced && asksOfficialChannels(value)) turn = { ...base, kind: "channels", voice: baoVoice("discovery", "info", browserVoiceMemory(), Math.random, eventId) };
    else if (!forced && (isBaoGreeting(value) || isBaoThanks(value))) turn = { ...base, kind: "greeting" };
    else {
      const words = catalogReady ? catalogVocabulary(products) : null;
      const inMenu = words ? (word: string) => words.has(word) || words.has(word.replace(/s$/, "")) || correctQuery(word, products).changed : undefined;
      const merged = forced ? { ctx: forced, kind: "change" as const } : mergeBaoTurnWithKind(lastCtx, value, inMenu);
      const note = merged.kind === "new" ? baoContinuityNote(lastCtx, merged.ctx) : undefined;
      turn = { ...base, ctx: merged.ctx, kind: "ask", voice: baoVoice("economy", "success", browserVoiceMemory(), Math.random, eventId), note };
      // Nada do que foi dito existe no cardápio nem forma um pedido: diz isso, em vez de "buscar" uma frase.
      if (!forced && merged.kind === "restart") turn = { ...base, ctx: merged.ctx, kind: "greeting", note: "Bora procurar outra coisa. O que vai ser?", next: ["Ver lanches", "Combos", "Promoções"] };
      else if (!forced && catalogReady) {
        const ctx = merged.ctx;
        const free = ctx.people === lastCtx.people && ctx.budget === null && !ctx.comboOnly && !ctx.withDrink && !ctx.drinksOnly && !ctx.excluded.length && ctx.sort === "relevance" && !ctx.sandwichOnly && !ctx.line;
        const vocabulary = catalogVocabulary(products);
        const known = correctQuery(ctx.terms.join(" "), products).query.split(/\s+/).some((word) => vocabulary.has(word) || vocabulary.has(word.replace(/s$/, "")));
        // Jeito de falar que o cadastro não escreve ("x salda"): o mesmo entendimento da busca vale aqui.
        const spoken = free && !known ? (conceptSearch(products, value) ?? []).filter((product) => product.disponivel !== false).sort((a, b) => a.price - b.price).slice(0, 4) : [];
        if (spoken.length) turn = { ...base, kind: "ingredient", ingredient: { text: "Achei estes no cardápio de agora:", rows: spoken.map((product) => ({ id: product.id, name: product.name, action: "Ver", kind: "view" as const })) } };
        else if (free && !known) { turn = { ...base, kind: "help", help: baoUnknownAnswer(ctx.terms.length === 1 ? ctx.terms[0] : null) }; sendBaoSignal("unanswered", ctx.terms.length === 1 ? ctx.terms[0] : value); sendBaoOutcome("unknown"); }
      }
    }
    commit(turn);
  };
  const asked = useRef("");
  useEffect(() => {
    if (!ask || !catalogReady || asked.current === ask) return;
    asked.current = ask; addTurn(ask); onAsked?.();
  }, [ask, catalogReady]);
  const [keepHistory, setKeepHistory] = useState(() => typeof window === "undefined" || baoKeepsHistory());
  // "Nova conversa" não perde nada por engano: dá para desfazer até começar outra.
  const [discarded, setDiscarded] = useState<Record<string, unknown> | null>(null);
  const restart = () => { setDiscarded(useBaoMemoryStore.getState().values); useBaoMemoryStore.getState().reset(); setHelpOpen(false); inputRef.current?.focus(); };
  const undoRestart = () => { if (!discarded) return; useBaoMemoryStore.setState({ values: discarded }); setDiscarded(null); };

  const productCard = (product: Product, voice = "", intent?: ProductIntent, hero?: { line: string | null; over?: boolean; off?: readonly string[] }) => {
    const discount = typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && product.oldPrice > product.price ? product.oldPrice - product.price : 0;
    const bundle = product.bundleItems ?? [];
    // Composição só é descrita quando todos os componentes existem e estão disponíveis no catálogo confirmado.
    const composed = bundle.length > 0 && bundle.every((component) => Number.isInteger(component.quantity) && component.quantity > 0 && productLookup.get(component.productId)?.disponivel !== false && productLookup.has(component.productId));
    return <div className={styles.pick} data-photo={product.image ? "true" : "false"} data-hero={hero ? "true" : undefined} key={product.id}>
      {product.image ? <div className={styles.pickImage}><CatalogThumb product={product} alt={product.name} sizes={hero ? "112px" : "72px"} /></div> : null}
      <div className={styles.pickCopy}>
        <strong>{product.name}</strong>
        <small>{baoContents(product, productLookup, hero?.off) || (bundle.length ? "Combo" : product.category === "bebidas" ? "Bebida" : "Lanche ou acompanhamento")}</small>
        {hero?.off?.length ? <small className={styles.pickOff}>Sem {hero.off.join(", ").toLocaleLowerCase("pt-BR")}</small> : null}
        <b>{currency(product.price)}</b>
        {hero?.line && <small className={styles.fits} data-bao-budget data-over={hero.over ? "true" : undefined}>{hero.over ? <Info size={14} aria-hidden="true" /> : <CircleCheck size={14} aria-hidden="true" />}{hero.line}</small>}
        {discount > 0 && <small className={styles.pickSaving}>{voice ? `${voice} · ` : ""}De {currency(product.oldPrice as number)} · economia de {currency(discount)}</small>}
      </div>
      <button type="button" className={styles.pickBtn} onClick={() => openProduct(product, intent)} aria-label={`Abrir detalhes de ${product.name}`}>{bundle.length ? "Ver combo" : product.category === "bebidas" ? "Ver bebida" : "Personalizar lanche"}<ChevronRight size={16} aria-hidden="true" /></button>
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

  // O que o cliente pediu na conversa segue com ele para o item: "sem cebola" vira recado do item; "adicionar bacon" já vem escolhido (ele vê e ajusta).
  const intentOf = (turn: Turn, personalize: boolean): ProductIntent | undefined => {
    const pick = parseBaoQuantityRequest(turn.query ?? turn.text);
    if (pick) return { quantity: pick.quantity, ...(pick.remove ? { observation: `Sem ${pick.remove}` } : {}), ...(pick.add ? { addonTerm: pick.add } : {}) };
    const question = parseBaoIngredientQuestion(turn.query ?? turn.text);
    if (!question) return undefined;
    if (question.polarity === "sem") return { observation: `Sem ${question.term}` };
    return personalize ? { addonTerm: question.term } : undefined;
  };
  // ER22: o tom escolhido no Admin vale para todas as famílias; sem família (aviso ou "não achei"), a redação fica neutra.
  const framed = (family: BaoFamily | null, text: string, seed = 0) => family ? baoFrame(family, text, knowledge?.voice, seed) : text;
  const opener = (family: BaoFamily, seed = 0) => { const line = baoOpener(family, knowledge?.voice, seed); return line ? <p className={styles.why}>{line}</p> : null; };

  const renderIngredient = (turn: Turn, showNote: boolean) => { const answer = liveIngredient(turn)!;
    const latest = turns[turns.length - 1]?.id === turn.id;
    const found = answer.collection ? answer.rows.flatMap((row) => productLookup.get(row.id) ?? []) : [];
    // ER33: na descoberta por ingrediente, do mais em conta ao mais caro, com os próximos passos daquele assunto.
    const follow = answer.contains ? baoDiscoveryFollowUps(answer.contains, found.map((item) => ({ name: item.name, price: item.price, ingredients: baoIngredientList(item) }))) : null;
    return <div className={styles.say} role="status">
    <p className={styles.lead}>{framed(answer.rows.length && !answer.allergyNote ? (answer.collection ? "options" : "answer") : null, follow?.lead ? `${answer.text.replace(/:$/, ".")} ${follow.lead}` : answer.text, turn.id)}</p>
    {answer.collection && <BaoCollection contains={answer.contains} products={follow ? [...found].sort((a, b) => a.price - b.price) : found} onOpen={openProduct} onAsk={latest && !follow ? (question) => addTurn(question) : undefined} />}
    {latest && follow && <div className={styles.refine}><span>Quer refinar sua escolha?</span><div className={styles.chips}>{follow.chips.map((chip) => <button type="button" className={styles.chip} key={chip.label} onClick={() => addTurn(chip.ask)}>{chip.label}</button>)}</div></div>}
    {!answer.collection && (expandedAnswers.has(turn.id) ? answer.rows : answer.rows.slice(0, 3)).map((row) => { const product = productLookup.get(row.id); if (!product) return null; const combo = Boolean(product.bundleItems?.length);
      return <div className={`${styles.pick} ${styles.pickRow}`} data-photo="true" key={row.id}>
        <div className={styles.pickImage}>{product.image ? <CatalogThumb product={product} alt={product.name} sizes="56px" /> : <span className={styles.pickIcon} aria-hidden="true"><UtensilsCrossed size={26} /></span>}</div>
        <div className={styles.pickCopy}><strong>{product.name}</strong><b>{currency(product.price)}</b>{row.detail && <small>{row.detail}</small>}</div>
        {row.kind === "personalize"
          ? <button type="button" className={styles.pickBtn} onClick={() => openProduct(product, intentOf(turn, true))} aria-label={`Personalizar ${product.name}`}><SlidersHorizontal size={16} aria-hidden="true" />Personalizar</button>
          : <button type="button" className={styles.pickBtn} onClick={() => openProduct(product)} aria-label={`Abrir detalhes de ${product.name}`}>{combo ? "Ver combo" : product.category === "bebidas" ? "Ver bebida" : "Ver lanche"}<ChevronRight size={16} aria-hidden="true" /></button>}
      </div>; })}
    {!answer.collection && answer.rows.length > 3 && !expandedAnswers.has(turn.id) && <button type="button" className={styles.more} aria-expanded="false" onClick={() => setExpandedAnswers((current) => new Set(current).add(turn.id))}>Ver mais {answer.rows.length - 3} {answer.rows.length - 3 === 1 ? "opção" : "opções"}</button>}
    {answer.openId && <div className={styles.chips}><button type="button" className={styles.chip} onClick={() => { const product = productLookup.get(answer.openId!); if (product) openProduct(product, answer.openLabel === "Deixar observação" ? intentOf(turn, false) : undefined); }}>{answer.openLabel ?? "Ver ingredientes"}</button></div>}
    {answer.allergyNote && showNote && <p className={styles.fineprint}>{BAO_ALLERGY_NOTE}</p>}
  </div>; };

  const renderMode = (mode: "pickup" | "delivery") => { const pickup = mode === "pickup";
    return <div className={styles.say} role="status">
      <p className={styles.lead}>{pickup ? "Tudo certo! Você prefere retirar seu pedido na loja." : "Combinado: você prefere receber em casa."}</p>
      <div className={`${styles.pick} ${styles.modeCard}`}>
        <span className={styles.pickCopy}><b>{pickup ? "Retirada na loja" : "Entrega"}</b><small>{pickup ? "Sem taxa de entrega" : "A taxa depende do bairro e entra ao finalizar"}</small></span>
        <button type="button" className={styles.pickBtn} onClick={() => { setPreferredDeliveryMode(mode); if (cartUnits > 0) onOpenCart?.(); else onClose?.(); }}>{cartUnits > 0 ? `Continuar com ${pickup ? "retirada" : "entrega"}` : "Ver o cardápio"}</button>
      </div>
      <p className={styles.fineprint}>Nada muda em pedido já enviado: isso é com a equipe. A escolha vale quando você confirmar o próximo.</p>
    </div>; };

  const renderOrder = (question: BaoOrderQuestion, seed: number) => {
    const past = Boolean(question.code || question.cancelled || question.kind === "details");
    const answer = describeBaoOrders(question, { loading: customerOrders.loading || (past && !customerOrders.historyReady), stale: customerOrders.activeStale, error: customerOrders.error, orders: past ? customerOrders.orders : customerOrders.activeOrders }, knowledge?.voice ?? DEFAULT_BAO_VOICE, seed);
    return <div className={styles.say} role="status">
      <strong>{answer.title}</strong>
      <p>{answer.text}</p>
      {answer.lines.map((line) => <p className={styles.why} key={line}>{line}</p>)}
      {answer.card && <BaoOrderCardView card={answer.card} first={question.kind} />}
      {answer.showOrders && <div className={styles.chips}>
        <button type="button" className={styles.chip} onClick={onOpenOrders}>Abrir Meus Pedidos</button>
        {answer.state === "limited" && <a className={styles.chip} href={businessWhatsAppUrl("Olá! Preciso de ajuda para acompanhar meu pedido no site da Da Família Lanches.")} target="_blank" rel="noopener noreferrer">Falar com a equipe</a>}
      </div>}
    </div>;
  };

  const setPlanQuantity = (turnId: number, index: number, quantity: number) => setTurns((current) => current.map((turn) => turn.id !== turnId || !turn.plan ? turn
    : { ...turn, plan: { ...turn.plan, lines: turn.plan.lines.map((line, at) => at === index ? { ...line, quantity } : line) } }));
  const renderPlan = (turn: Turn, isLast: boolean) => {
    const plan = turn.plan!;
    const ask = turn.ambiguous && <div className={styles.say} role="status">
      <p className={styles.lead}>{framed(turn.ambiguous.unknown ? null : "clarify", turn.ambiguous.unknown ? `Não achei “${turn.ambiguous.said}” no cardápio. Qual destes você quer?` : turn.ambiguous.said ? `Qual “${turn.ambiguous.said}” você quer?` : "Qual deles?", turn.id)}</p>
      {isLast && <div className={styles.chips}>{turn.ambiguous.options.map((optionId) => productLookup.get(optionId)).filter((product): product is Product => Boolean(product))
        .map((product) => <button type="button" className={styles.chip} key={product.id} onClick={() => addTurn(plan.pending?.length ? product.name : `${plan.lines.length ? "mais " : ""}${turn.ambiguous!.quantity} ${product.name}${turn.ambiguous!.note ? ` ${turn.ambiguous!.note}` : ""}`)}>{product.name} · {currency(product.price)}</button>)}</div>}
    </div>;
    if (ask && !plan.lines.length) return ask;
    const quote = quoteBaoPlan(plan, products);
    if (!catalogReady) return <p className={styles.why}>Aguardando o cardápio para refazer a conta.</p>;
    if (!quote.rows.length) return <p className={styles.why}>Os itens dessa conta não estão disponíveis agora.</p>;
    // Falas antigas ficam como resumo: a conta que vale é sempre a mais recente.
    if (!isLast) return <p className={styles.why}>{quote.rows.map((row) => `${row.quantity}× ${row.product.name}`).join(", ")} · {currency(quote.subtotal)}</p>;
    const mode = plan.mode === "pickup" ? "Retirada, sem taxa de entrega." : plan.mode === "delivery" ? "A taxa de entrega depende do bairro e entra ao finalizar." : "Antes de taxa de entrega, adicionais e descontos.";
    return <>
      <div className={styles.say} role="status">
        <p className={styles.lead}>{framed("price", turn.planIntent === "per_person"
          ? quote.perPerson !== null ? `Dá ${currency(quote.perPerson)} por pessoa, para ${plan.people}.` : "Para dividir, me diga quantas pessoas são."
          : turn.planIntent === "correction" ? `Ajustei: ${currency(quote.subtotal)}.` : turn.planIntent === "selection" ? "Este é o que separamos:" : turn.ambiguous ? `Até agora, ${currency(quote.subtotal)}. Falta escolher ${turn.ambiguous.said ? `qual “${turn.ambiguous.said}”` : "um item"}.` : `Fica ${currency(quote.subtotal)}.`, turn.id)}</p>
        {quote.overBudget !== null && <p className={styles.why}>Passa {currency(quote.overBudget)} do limite de {currency(plan.budget!)}.</p>}
        {quote.underBudget !== null && <p className={styles.why}>Dentro do limite de {currency(plan.budget!)}{quote.underBudget > 0 ? `, sobram ${currency(quote.underBudget)}` : ""}.</p>}
        {turn.planIntent !== "per_person" && quote.perPerson !== null && <p className={styles.why}>{currency(quote.perPerson)} por pessoa, para {plan.people}.</p>}
        {quote.missing ? <p className={styles.why}>Um item saiu do cardápio e ficou fora da conta.</p> : null}
      </div>
      <BaoPlanCard quote={quote} note={mode} partial={Boolean(turn.ambiguous)} onOpen={openProduct} onQuantity={quote.missing ? undefined : (index, quantity) => setPlanQuantity(turn.id, index, quantity)} />
      {ask}
    </>;
  };

  const renderPrice = (price: { productId: string; extra: string[]; options?: string[] }) => {
    if (price.options) return <>{price.options.map((optionId) => productLookup.get(optionId)).filter((item): item is Product => Boolean(item)).map((item) => productCard(item))}</>;
    const product = productLookup.get(price.productId);
    if (!product) return <p className={styles.why}>Esse item não está disponível agora.</p>;
    const inside = plainSpeech(`${product.name} ${product.description} ${(product.detailsItems ?? []).join(" ")}`);
    const options = availableAddonsForProduct(product, addons).filter((addon) => addon.disponivel === true);
    return <>
      <div className={styles.say} role="status"><p className={styles.lead}>{framed("price", `${product.name} sai por ${currency(product.price)}.`, product.price)}</p>
        {price.extra.map((term) => {
          const addon = options.find((item) => plainSpeech(item.name).includes(plainSpeech(term)));
          return <p className={styles.why} key={term}>{inside.includes(plainSpeech(term)) ? `Já vem com ${term}.${addon ? ` Para reforçar: + ${currency(addon.price)}.` : ""}`
            : addon ? `Com ${addon.name.toLocaleLowerCase("pt-BR")}: + ${currency(addon.price)}, total ${currency(product.price + addon.price)}.` : `Não achei ${term} como adicional deste item.`}</p>;
        })}</div>
      {productCard(product)}
    </>;
  };
  const districtRates = useBaoDistrictRates(turns.some((turn) => turn.kind === "fee"));
  const renderFee = (text: string) => {
    if (districtRates.loading) return <p className={styles.why}>Conferindo a tabela de bairros…</p>;
    const said = ` ${normalizeDistrict(text)} `;
    const named = districtRates.rates.filter((rate) => said.includes(` ${normalizeDistrict(rate.nome)} `)).sort((a, b) => b.nome.length - a.nome.length)[0];
    const rate = named ? matchDeliveryRate(named.nome, districtRates.rates) : undefined;
    const fee = Number(rate?.taxa);
    // Nome incompleto ("Centro"): mostra os bairros da tabela que contêm o que foi dito, sem escolher por conta própria.
    const word = /\b(?:pro|pra|para o|para a|para|no|na|do|da|ao)\s+([a-z0-9]{4,}(?: [a-z0-9]+)?)\b/.exec(said)?.[1];
    const close = !rate && word ? districtRates.rates.filter((item) => ` ${normalizeDistrict(item.nome)} `.includes(` ${word} `) && Number.isFinite(Number(item.taxa))).slice(0, 5) : [];
    if (close.length) return <div className={styles.say} role="status"><p className={styles.lead}>{framed("delivery", "Na tabela encontrei:", text.length)}</p>
      {close.map((item) => <p className={styles.why} key={item.nome}>{item.nome}: {Number(item.taxa) === 0 ? "sem taxa" : currency(Number(item.taxa))}</p>)}
      <p className={styles.why}>O checkout confere de novo com o seu endereço.</p></div>;
    if (!rate || !Number.isFinite(fee) || fee < 0) return <div className={styles.say} role="status"><p className={styles.lead}>{framed("delivery", "A taxa depende do bairro.", text.length)}</p>
      <p className={styles.why}>{districtRates.failed ? "Não consegui ler a tabela agora." : "Não achei esse bairro na tabela."} O valor aparece ao informar o endereço, antes de confirmar.</p></div>;
    return <div className={styles.say} role="status"><p className={styles.lead}>{framed("delivery", fee === 0 ? `Entrega sem taxa para ${rate.nome}.` : `A taxa para ${rate.nome} é ${currency(fee)}.`, text.length)}</p>
      <p className={styles.why}>Vale a tabela de agora; o checkout confere de novo com o seu endereço.</p></div>;
  };

  const renderCompare = (pair: [string, string], excluded: readonly string[]) => {
    const [a, b] = pair.map((id) => productLookup.get(id));
    if (!a || !b) return <p className={styles.why}>Um desses itens saiu do cardápio confirmado.</p>;
    const comparison = baoCompareProducts(a, b);
    const summary = baoCompareSummary(a, b);
    return <div className={styles.say} role="status">
      <p className={styles.lead}>{framed("compare", summary.lead, a.price + b.price)}</p>
      {excluded.length > 0 && <p className={styles.why}>{[a, b].map((product) => {
        const removable = excluded.filter((term) => baoRemovableFor([product], [term]).length);
        return removable.length === excluded.length ? `${product.name}: dá para tirar ${excluded.join(" e ")}.` : `${product.name}: confirme com a equipe se dá para tirar ${excluded.join(" e ")}.`;
      }).join(" ")}</p>}
      <BaoCompareCards products={[a, b]} onOpen={openProduct} />
      {summary.saving && <div className={styles.savingNote}><Wallet size={20} aria-hidden="true" /><span><strong>Quer economizar?</strong>{summary.saving}</span></div>}
      <details className={styles.compareMore}><summary>Comparar ingredientes</summary>
        {comparison.lines.map((line) => <p className={styles.why} key={line}>{line}</p>)}
      </details>
      {comparison.partial && <p className={styles.fineprint}>Comparei só o que está publicado; a lista pode não estar completa.</p>}
      <div className={styles.chips}><button type="button" className={styles.chip} onClick={() => addTurn("Combos")}>Montar um combo</button></div>
    </div>;
  };

  const renderCoupon = () => <div className={styles.say} role="status">
    {welcome === undefined ? <div className={styles.skeletonLine} aria-label="Conferindo cupons" /> : welcome
      ? <>{opener("coupon")}<strong>Na primeira compra tem o {welcome.code}.</strong><p>{welcome.sentence}</p><p className={styles.why}>O campo “Cupom ou benefício” fica no segundo passo da finalização; o valor é conferido antes de confirmar.</p></>
      : <><strong>Não vi cupom público valendo agora.</strong><p>Se você recebeu um, digite em “Cupom ou benefício”, no segundo passo da finalização.</p></>}
    <div className={styles.chips}><button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button></div>
  </div>;

  const renderDelivery = (econ: BaoEconomy) => <div className={styles.say} role="status">
    {opener("delivery")}<strong>{econ.headline}</strong>
    <p>{econ.summary}</p>
    <BaoProgress econ={econ} />
    {econ.lines.map((line) => <p className={styles.why} key={line}>{line}</p>)}
    {econ.options.length > 0 && <details className={styles.insight}><summary><Lightbulb size={16} aria-hidden="true" />Posso comparar um complemento para a sacola<span>Comparar opções</span></summary>
      <ul>{econ.options.map((option) => <li key={option.productId}>
        <span><strong>{option.name}</strong> · {currency(option.price)} → sacola em {currency(option.newSubtotal)}{option.excess > 0 ? `, ${currency(option.excess)} acima da meta` : ""}</span>
        <button type="button" className={styles.chip} onClick={() => { const product = productLookup.get(option.productId); if (product) openProduct(product); }}>Ver</button></li>)}</ul>
    </details>}
    <div className={styles.chips}>
      <button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button>
      <button type="button" className={styles.chip} onClick={onClose}>Continuar comprando</button>
    </div>
  </div>;

  /** "Dá para montar assim": o item que atende se acrescentar ou retirar algo, com o preço já somado. */
  const renderBuilds = (ctx: BaoContext, shown: readonly string[] = []) => {
    const builds = baoBuildOptions(products, (product) => availableAddonsForProduct(product, addons), ctx.terms, ctx.excluded)
      // O que já aparece como resposta não se repete como montagem.
      .filter((build) => build.add.length || !shown.includes(build.product.id))
      // Para um grupo, o limite vale para todos juntos, um lanche por pessoa.
      .filter((build) => ctx.budget === null || Math.round(build.total * 100) * (ctx.people ?? 1) <= Math.round(ctx.budget * 100));
    if (!builds.length) return null;
    const group = ctx.people && ctx.people > 1 ? ctx.people : 0;
    return <div className={styles.others}><p className={styles.why}>Dá para montar assim:</p>
      {builds.map(({ product, add, remove, total }) => <div className={`${styles.pick} ${styles.pickRow}`} data-photo="true" key={product.id}>
        <div className={styles.pickImage}>{product.image ? <CatalogThumb product={product} alt={product.name} sizes="56px" /> : <span className={styles.pickIcon} aria-hidden="true"><UtensilsCrossed size={26} /></span>}</div>
        <div className={styles.pickCopy}><strong>{product.name}</strong><small>{[...add.map((item) => `com ${item.name.toLocaleLowerCase("pt-BR")} (+ ${currency(item.price)})`), ...remove.map((label) => `sem ${label.toLocaleLowerCase("pt-BR")}`)].join(" · ")}</small><b>{currency(total)}{group ? ` cada · ${currency(Math.round(total * 100) * group / 100)} para ${group}` : ""}</b></div>
        <button type="button" className={styles.pickBtn} onClick={() => openProduct(product, { ...(remove.length ? { removed: remove } : {}), ...(add[0] ? { addonTerm: add[0].name } : {}) })} aria-label={`Personalizar ${product.name}`}><SlidersHorizontal size={16} aria-hidden="true" />Montar</button>
      </div>)}
    </div>;
  };
  const renderAsk = (turn: Turn, offers: ReturnType<typeof computeResults>, isLast: boolean) => {
    const ctx = turn.ctx;
    const first = offers[0], rest = offers.slice(1, 6);
    // Falas antigas ficam como resumo: avisos de catálogo e alternativas valem só para a pergunta atual.
    if (!isLast && (!catalogReady || !first)) return <p className={styles.why}>Não mostrei opções para esse pedido.</p>;
    // A retirada liberada vai junto para o item; em combo, como observação.
    const intentFor = (offer: (typeof offers)[number]): ProductIntent | undefined => !offer.remove?.length ? undefined
      : offer.product.bundleItems?.length ? { observation: `Sem ${offer.remove.join(", ")}` } : { removed: offer.remove };
    if (!hasBaoConstraint(ctx)) return <div className={styles.say}>{opener("clarify")}<strong>Me conta um pouco mais.</strong><p>Quantas pessoas vão comer, quanto quer gastar ou um ingrediente que você gosta.</p></div>;
    if (!catalogReady) return loading
      ? <div className={styles.say} role="status" aria-label="Carregando sugestões do cardápio"><div className={styles.skeletonLine} /><div className={styles.skeletonLine} style={{ width: "70%" }} /></div>
      : !error && source === "hybrid" && !products.length
      ? <div className={styles.say} role="status"><strong>O cardápio está sem itens publicados agora.</strong><p>Assim que voltar, eu separo as opções. Se precisar, fale com a equipe.</p></div>
      : <div className={styles.say} role="status"><strong>Não consegui atualizar o cardápio agora.</strong><p>Você pode pesquisar direto no cardápio ou falar com a equipe.</p></div>;
    if (!first) {
      // Nada dentro do limite: mostra o mais em conta que atende o resto, sem pedir para abrir mão da restrição.
      const beyond = ctx.budget !== null && (ctx.excluded.length || ctx.terms.length || ctx.comboOnly)
        ? [...computeResults(dropFromBaoContext(ctx, "budget"))].sort((a, b) => a.estimatedProductTotal - b.estimatedProductTotal)[0] : undefined;
      if (beyond) return <><div className={styles.say} role="status"><p data-bao-answer>Até {currency(ctx.budget as number)} não tem. O mais em conta que atende é o <strong>{beyond.product.name}</strong>.</p></div>
        {productCard(beyond.product, "", intentFor(beyond), { line: baoBudgetLine(ctx, beyond), over: true, off: beyond.remove })}</>;
      // O que atenderia o pedido se não fosse o ingrediente, e a loja deixa retirar: é resposta, não lista vazia.
      const open = !ctx.terms.length && ctx.budget === null && !ctx.comboOnly;
      const removable = ctx.excluded.length && !ctx.comboOnly ? baoRemovableFor(open ? products : computeResults(dropFromBaoContext(ctx, "excluded")).map((offer) => offer.product)
        .filter((product) => !product.bundleItems?.length && (ctx.budget === null || Math.round(product.price * 100) * (ctx.people ?? 1) <= Math.round(ctx.budget * 100))), ctx.excluded) : [];
      if (removable.length) return <div className={styles.say} role="status"><strong>Dá pra tirar {ctx.excluded.join(" e ")} {removable.length === 1 ? "deste" : "destes"}.</strong>
        <p className={styles.why}>Escolha o lanche e o pedido de retirada já vai como observação.</p>
        {removable.map((product) => <div className={`${styles.pick} ${styles.pickRow}`} data-photo="true" key={product.id}>
          <div className={styles.pickImage}>{product.image ? <CatalogThumb product={product} alt={product.name} sizes="56px" /> : <span className={styles.pickIcon} aria-hidden="true"><UtensilsCrossed size={26} /></span>}</div>
          <div className={styles.pickCopy}><strong>{product.name}</strong><b>{currency(product.price)}</b></div>
          <button type="button" className={styles.pickBtn} onClick={() => openProduct(product, { observation: `Sem ${ctx.excluded.join(", ")}` })} aria-label={`Personalizar ${product.name}`}><SlidersHorizontal size={16} aria-hidden="true" />Personalizar</button>
        </div>)}
        <p className={styles.fineprint}>{BAO_ALLERGY_NOTE}</p></div>;
      // Diagnóstico com evidência: só aponta o que realmente impede, e oferece tirar exatamente isso.
      const diagnosis = diagnoseBaoEmpty(ctx, (candidate) => computeResults(candidate).length);
      const hints = ctx.terms.length === 1 && !ctx.excluded.length && ctx.budget === null && !ctx.comboOnly ? suggestCatalogQueries(products, ctx.terms[0], 3) : [];
      const builds = ctx.comboOnly ? null : renderBuilds(ctx);
      if (builds) return <><div className={styles.say} role="status"><strong>Pronto assim não tem, mas dá para montar.</strong></div>{builds}</>;
      return <div className={styles.say} role="status"><strong>{baoPhrase("empty", knowledge?.voice, turn.id)}</strong><p>{describeBaoDiagnosis(diagnosis)}</p>
        <div className={styles.chips} role="group" aria-label="Ajustar o pedido">
          {diagnosis.blockers.map((blocker) => <button type="button" className={styles.chip} key={blocker.key} onClick={() => addTurn(`Tirar ${blocker.label}`, dropFromBaoContext(ctx, blocker.key))}>Tirar {blocker.label}</button>)}
          {hints.map((name) => <button type="button" className={styles.chip} key={name} onClick={() => onFindProduct(name)}>{name}</button>)}
        </div></div>;
    }
    const people = ctx.people;
    // Pergunta aberta pelo cardápio já abre a coleção; pedido com critério mostra primeiro a melhor opção.
    const listing = /\b(quais|card[aá]pio|o que (voc[eê]s )?t[eê]m)\b/i.test(turn.text) && offers.length > 2;
    return <>
      {(() => {
        const line = baoAnswerLine(ctx, first), [before, ...after] = line.split(first.product.name);
        return <div className={styles.say} role="status"><p data-bao-answer>{baoPhrase(people && people > 1 ? "foundGroup" : "found", knowledge?.voice, turn.id)} {after.length ? <>{before}<strong>{first.product.name}</strong>{after.join(first.product.name)}</> : line}</p></div>;
      })()}
      {isLast ? productCard(first.product, turn.voice, intentFor(first), { line: baoBudgetLine(ctx, first), off: first.remove }) : <p className={styles.why}><strong>{first.product.name}</strong> · {currency(first.product.price)}</p>}
      {isLast && isBaoWhy(turn.text) && <section className={styles.reason} data-bao-why><h4>Por que escolhi esse?</h4><p>{baoReason(ctx, offers)}</p></section>}
      {isLast && !showAll && !listing && (() => {
        const other = baoAlternative(ctx, offers, productLookup);
        return other && <button type="button" className={styles.other} data-bao-other onClick={() => openProduct(other.offer.product, intentFor(other.offer))}>
          <strong>Outra opção: {other.offer.product.name}</strong><b>{currency(other.offer.product.price)}</b><span>{other.note}</span></button>;
      })()}
      {isLast && ctx.excluded.length > 0 && !ctx.drinksOnly && <p className={styles.safety}>Retirar ou não listar um ingrediente NÃO garante ausência no preparo. Se for alergia, confirme com a equipe.</p>}
      {isLast && rest.length > 1 && !showAll && !listing && <button type="button" className={styles.more} aria-expanded="false" onClick={() => setShowAll(true)}>Ver mais {rest.length - 1} {rest.length === 2 ? "opção" : "opções"}</button>}
      {isLast && (showAll || listing) && <BaoCollection products={offers.slice(1, 12).map((offer) => offer.product)} onOpen={(product) => { const offer = offers.find((item) => item.product.id === product.id); openProduct(product, offer && intentFor(offer)); }} onAsk={ctx.drinksOnly || ctx.terms.length || ctx.excluded.length || ctx.comboOnly || ctx.sort === "cheapest" ? undefined : (question) => addTurn(question)} />}
      {isLast && !ctx.drinksOnly && ctx.excluded.length > 0 && renderBuilds(ctx, offers.filter((offer) => offer.remove?.length).map((offer) => offer.product.id))}
      {isLast && !ctx.drinksOnly && (() => {
        const chips: { label: string; text: string }[] = [];
        if ((ctx.excluded.length > 0 || ctx.terms.length > 0) && offers.some((offer) => offer.product.price < first.product.price)) chips.push({ label: "Opção mais econômica", text: "mais barato" });
        if (!ctx.people) chips.push({ label: "Para 2 pessoas", text: "para 2 pessoas" });
        if (ctx.budget === null) chips.push({ label: `Até R$ ${Math.max(10, Math.ceil(first.product.price / 10) * 10)}`, text: `até R$ ${Math.max(10, Math.ceil(first.product.price / 10) * 10)}` });
        if (!ctx.withDrink && offers.some((offer) => offer.product.bundleItems?.length)) chips.push({ label: "Com bebida", text: "e com bebida" });
        if (!ctx.excluded.includes("bacon") && !ctx.terms.includes("bacon")) chips.push({ label: "Sem bacon", text: "sem bacon" });
        if (!ctx.comboOnly && offers.some((offer) => !offer.product.bundleItems?.length)) chips.push({ label: "Só combos", text: "só combos" });
        if (!ctx.terms.length && !ctx.excluded.length && ctx.sort !== "cheapest" && offers.length > 1) chips.push({ label: "Mais baratas", text: "mais baratas" });
        return chips.length > 0 ? <div className={styles.refine}><span>Quer refinar sua escolha?</span><div className={styles.chips}>{chips.slice(0, 3).map((chip) => <button type="button" className={styles.chip} key={chip.label} onClick={() => addTurn(chip.text)}>{chip.label}</button>)}</div></div> : null;
      })()}
    </>;
  };

  // Próximo passo ligado ao que acabou de ser respondido; agradecimento e assunto resolvido não pedem mais nada.
  const nextSteps = (turn: Turn): string[] => {
    if (turn.next) return turn.next;
    if (turn.kind === "ask" && turn.ctx.drinksOnly) return ["Ver lanches", "Combos"];
    if (turn.kind === "ingredient") { const answer = liveIngredient(turn); if (answer?.contains) return []; const rows = answer?.rows.length ?? 0;
      if (answer?.rows.some((row) => productLookup.get(row.id)?.category === "bebidas")) return ["Ver lanches", "Combos"];
      return rows === 1 ? ["O que vem nele?", "Tem bebida?"] : rows > 1 ? ["Tem bebida?", "Combos"] : ["Ver lanches", "Falar com atendente"]; }
    if (turn.kind === "help") { const answer = liveHelp(turn); if (answer && /não achei|não entendi/i.test(answer.title)) return ["Ver lanches", "Combos", "Promoções"];
      return !answer || answer.action === "human" || answer.action === "orders" ? [] : ["Ver lanches", "Combos"]; }
    if (turn.kind === "coupon" || turn.kind === "channels") return ["Ver lanches", "Combos"];
    if (turn.kind === "greeting" && !isBaoThanks(turn.text)) return ["Para 2 pessoas", "Combos", "Promoções"];
    return [];
  };

  // Só a última pergunta sobre pedido mostra o estado ao vivo; as anteriores não repetem dados que podem ter mudado.
  // O aviso de alergia aparece uma única vez na conversa, na primeira resposta em que faz sentido.
  const firstNoteIndex = turns.findIndex((turn) => turn.kind === "ingredient" && turn.ingredient?.allergyNote);
  const lastOrderIndex = turns.reduce((found, turn, index) => (turn.kind === "order" ? index : found), -1);
  const knownOrderCode = openOrder ? String(openOrder.id ?? "").slice(-6).toUpperCase() || null : null;
  const callbacks = { onTour: () => onTour?.(), onOpenCart: () => onOpenCart?.(), onOpenOrders: () => onOpenOrders?.() };
  return <>
    <div className={styles.body} aria-label="Conversa com o Bão" ref={bodyRef} onScroll={rememberScroll}>
      {turns.length === 0 && discarded && <div className={styles.undo} role="status"><span>Conversa apagada.</span><button type="button" onClick={undoRestart}>Desfazer</button></div>}
      {cartUnits > 0 && <button type="button" className={styles.bag} onClick={onOpenCart}><ShoppingBag size={18} aria-hidden="true" /><span>Sua sacola · {cartUnits === 1 ? "1 item" : `${cartUnits} itens`}</span><b>{currency(cartTotal)}</b><ChevronRight size={18} aria-hidden="true" /></button>}

      {turns.length === 0 && <>
        <div className={styles.hello}><strong>O que tá dando vontade hoje?</strong><p>Me conta o que você gosta. Eu te ajudo a montar o pedido.</p>{campaignMessage(campaign, "greeting") && <p className={styles.season}>{campaignMessage(campaign, "greeting")}</p>}</div>
        <div className={styles.intents} role="group" aria-label="Atalhos">
          {BAO_INTENTS.map(({ label, hint, ask: question, tone, Icon }) => <button type="button" className={styles.intent} data-tone={tone} key={label} onClick={() => { if (question) { addTurn(question); return; } setDraft("Quero com "); inputRef.current?.focus(); }}>
            <span aria-hidden="true"><Icon size={20} strokeWidth={1.8} /></span><strong>{label}</strong><small>{hint}</small>
          </button>)}
        </div>
        {proactive?.id === "bao-complement" && complements[0] && <div className={styles.say}><strong>Quer completar seu pedido?</strong><p>{complements[0].title}</p>
          <div className={styles.pick} data-photo={complements[0].product.image ? "true" : "false"}>{complements[0].product.image ? <div className={styles.pickImage}><CatalogThumb product={complements[0].product} alt={complements[0].product.name} sizes="72px" /></div> : null}
            <div className={styles.pickCopy}><strong>{complements[0].product.name}</strong><b>{currency(complements[0].product.price)}</b></div>
            <button type="button" className={styles.pickBtn} onClick={() => openProduct(complements[0].product)} aria-label={`Abrir detalhes de ${complements[0].product.name}`}>Ver<ChevronRight size={16} aria-hidden="true" /></button></div></div>}
        {proactive?.id === "bao-delivery" && economy && <div className={styles.say}><strong>{economy.headline}</strong><p>{economy.summary}</p><BaoProgress econ={economy} /></div>}
      </>}

      {turns.map((turn, index) => {
        const isLast = index === turns.length - 1;
        return <div className={styles.turn} key={turn.id} ref={isLast ? lastRef : undefined} data-bao-context={turn.kind === "ask" ? describeBaoContext(turn.ctx) : undefined}>
          {turn.kind !== "bag" && <div className={styles.you}>{turn.text}</div>}
          {turn.note && turn.kind !== "bag" && <p className={turn.kind === "greeting" || turn.kind === "feedback" ? styles.lead : styles.why}>{turn.note}</p>}
          {turn.kind === "help" && !/pix|pag|cancel|problema|erro|não achei|não entendi|alerg/i.test(liveHelp(turn)?.title ?? "erro") && opener("help", turn.id)}
          {turn.kind === "help" && <DFLAssistHelpDesk query={turn.text} answer={liveHelp(turn)} orderCode={knownOrderCode} {...callbacks} />}
          {turn.kind === "help" && isLast && <div className={styles.helped} role="group" aria-label="Avaliar a resposta">{rated === turn.id ? <span>Obrigado por avisar!</span> : <><span>Isso ajudou?</span><button type="button" onClick={() => rate(turn.id, "helped")}>Sim</button><button type="button" onClick={() => rate(turn.id, "not_helped")}>Não</button></>}</div>}
          {turn.kind === "channels" && <DFLAssistHelpDesk query={turn.text} voice={turn.voice} {...callbacks} />}
          {turn.kind === "order" && turn.order && (index === lastOrderIndex ? renderOrder(turn.order, turn.id) : <p className={styles.why}>A situação atualizada do pedido está mais abaixo.</p>)}
          {turn.kind === "ingredient" && turn.ingredient && renderIngredient(turn, index === firstNoteIndex)}
          {turn.kind === "bag" && <div className={styles.say} role="status"><p className={styles.lead}>{turn.note}</p></div>}
          {turn.kind === "compare" && turn.pair && renderCompare(turn.pair, turn.ctx.excluded)}
          {turn.kind === "coupon" && renderCoupon()}
          {turn.kind === "mode" && turn.mode && renderMode(turn.mode)}
          {turn.kind === "mine" && turn.mine && <DFLAssistMine kind={turn.mine} text={turn.text} products={listed} catalogReady={catalogReady} onOpen={openProduct} />}
          {turn.kind === "plan" && turn.plan && renderPlan(turn, isLast)}
          {turn.kind === "price" && turn.price && renderPrice(turn.price)}
          {turn.kind === "fee" && renderFee(turn.text)}
          {turn.kind === "delivery" && turn.econ && (economy ? renderDelivery(isLast ? economy : turn.econ) : <p className={styles.why}>A situação da entrega grátis está na sua sacola.</p>)}
          {turn.kind === "feedback" && <div className={styles.say} role="status">{turn.feedback === "reclamacao" && <div className={styles.chips}>
            <button type="button" className={styles.chip} onClick={onOpenOrders}>Abrir Meus Pedidos</button>
            <a className={styles.chip} href={businessWhatsAppUrl("Olá! Quero falar sobre um pedido da Da Família Lanches.")} target="_blank" rel="noopener noreferrer">Falar com a equipe</a>
          </div>}</div>}
          {turn.kind === "greeting" && <div className={styles.say} role="status">{turn.note ? null : (([title, body]) => <><strong>{title}</strong><p>{body}</p></>)(baoSmallTalk(isBaoThanks(turn.text) ? "thanks" : "hello", knowledge?.voice))}</div>}
          {turn.kind === "ask" && renderAsk(turn, results[index] ?? [], isLast)}
          {isLast && nextSteps(turn).length > 0 && <div className={styles.chips} role="group" aria-label="Para continuar">{nextSteps(turn).map((step) => <button type="button" className={styles.chip} key={step} onClick={() => addTurn(step)}>{step}</button>)}</div>}
        </div>;
      })}
    </div>
    <div className={styles.composerWrap}>
      {helpOpen && <div className={styles.helpMenu} id="bao-help-menu">
        {turns.length > 0 && <button type="button" onClick={() => { setHelpOpen(false); restart(); }}><RotateCcw size={16} aria-hidden="true" />Nova conversa</button>}
        <button type="button" onClick={() => { setHelpOpen(false); onTour?.(); }}><BookOpen size={16} aria-hidden="true" />Como fazer meu pedido?</button>
        <a href={businessWhatsAppUrl("Olá! Preciso de ajuda para escolher ou finalizar meu pedido no site da Da Família Lanches.")} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden="true" />Falar com a equipe pelo WhatsApp</a>
        <button type="button" role="switch" aria-checked={keepHistory} onClick={() => { setBaoKeepsHistory(!keepHistory); setKeepHistory(!keepHistory); }}><History size={16} aria-hidden="true" />{keepHistory ? "Conversa guardada neste aparelho · tocar para não guardar" : "Conversa não é guardada · tocar para guardar"}</button>
        <p className={styles.note}>O WhatsApp é atendimento, não confirma nem cria um pedido. Sua sacola e seus dados não são enviados.</p>
      </div>}
      <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); addTurn(draft); }}>
        <button type="button" className={styles.moreOptions} aria-label="Mais opções" aria-expanded={helpOpen} aria-controls="bao-help-menu" onClick={() => setHelpOpen((open) => !open)}><MoreHorizontal size={20} aria-hidden="true" /></button>
        <div className={styles.askField}><textarea ref={inputRef} id="dfl-assist-ingredients" rows={1} autoComplete="off" maxLength={240} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); addTurn(draft); } }} placeholder="Pergunte ao Bão…" aria-label="Conte ao Bão o que você procura" enterKeyHint="send" /></div>
        <button type="submit" className={styles.send} disabled={!draft.trim()} aria-label="Enviar ao Bão"><ArrowUp size={20} aria-hidden="true" /></button>
      </form>
      <p className={styles.source}>Informações baseadas no cardápio da família.</p>
    </div>
  </>;
}
