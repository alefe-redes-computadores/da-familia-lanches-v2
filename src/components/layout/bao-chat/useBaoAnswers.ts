"use client";

/** O que o Bão sabe agora: rolagem, ofertas, entrega e respostas de atendimento. */
import { composeBaoDiscovery } from "@/lib/baoResponse";
import { useState, useRef, useLayoutEffect, useMemo, useEffect } from "react";
import { resolveBusinessHelp } from "@/lib/one/businessHelp";
import { useBaoMemoryStore } from "@/store/baoSession";
import { searchCatalogRelations } from "@/lib/one/catalogKnowledge";
import type { Product } from "@/data/products";
import { prepareDFLRecommendationCatalog } from "@/lib/dflAssistRecommendations";
import { selectSmartCartSuggestions } from "@/lib/smartCart";
import { type DFLHelpAnswer, resolveDFLAssistHelp } from "@/lib/dflAssistGuidance";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { type ContextDecision, selectContextDecision } from "@/lib/one/contextDecision";
import { resolveBaoService, baoOfficialFirst, resolveBaoLoyalty, baoUnknownAnswer } from "@/lib/baoService";
import { sendBaoOutcome, sendBaoBad } from "@/lib/baoSignalClient";
import { baoTopicOf } from "@/lib/baoSignals";
import { baoOrderPaymentLine } from "@/lib/baoOrderStatus";
import { baoSpeech, resolveBaoPrepay, resolveBaoPaused, resolveBaoInstitutional, composeBaoAnswers } from "@/lib/baoExperience";
import { channelState, platformName } from "@/lib/officialChannels";
import { storeAddressLine } from "@/lib/storeProfile";
import { baoOffers } from "@/lib/baoOffers";
import { EMPTY_BAO_CONTEXT, type BaoContext, hasBaoConstraint, baoDeliveryEconomy, parseBaoIngredientQuestion, baoSubjectProducts, baoRelationQuery, baoIngredientAnswer, baoIngredientList, isBaoDeliveryQuestion, baoDeliveryAnswer, parseBaoListQuestion, baoListAnswer, parseBaoCompositionQuestion, baoCompositionAnswer, parseBaoPriceQuestion, baoPriceAnswer, parseBaoQuantityRequest } from "@/lib/baoConversation";
import { Turn } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoSources } from "@/components/layout/bao-chat/useBaoSources";

export function useBaoAnswers(m: ReturnType<typeof useBaoSources>) {
  const { campaign, products, listed, loading, error, source, relationIndex, shopStatus, paymentFacts, loyaltyRule, taughtAnswer, cartItems, cartTotal, cartUnits, commercial, user, storeProfile, officialChannels, customerOrders, turns, draft, inputRef, bodyRef, lastRef } = m;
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
      if (turn.kind === "discover") { const id = composeBaoDiscovery(products)?.primary; const product = id ? productLookup.get(id) : undefined; return product ? [product] : []; }
      if (turn.kind === "worth" && turn.ids) return turn.ids.map((id) => productLookup.get(id)).filter((product): product is Product => Boolean(product));
      if (turn.kind === "compare" && turn.pair) return turn.pair.map((id) => productLookup.get(id)).filter((product): product is Product => Boolean(product));
      if (turn.kind === "ingredient") { const answer = liveIngredient(turn); return (answer?.rows ?? []).map((row) => productLookup.get(row.id)).filter((product): product is Product => Boolean(product)); }
      if (turn.kind === "plan") return (turn.ambiguous?.options ?? turn.plan?.lines.map((line) => line.productId) ?? []).map((id) => productLookup.get(id)).filter((product): product is Product => Boolean(product));
      if (turn.kind !== "greeting") return [];
    }
    return [];
  };

  return { ...m, catalogReady, rememberScroll, productLookup, benefit, lastCtx, computeResults, results, complements, economy, proactive, ingredientFor, openOrder, factualAnswer, guidedAnswer, liveHelp, rated, rate, liveIngredient, shownProducts };
}
