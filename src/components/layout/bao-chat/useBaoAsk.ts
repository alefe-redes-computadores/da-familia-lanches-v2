"use client";

/** Entender a mensagem e acrescentar a resposta à conversa. */
import { mentionedCouponCode } from "@/lib/couponCart";
import { baoBlockedCombo } from "@/lib/baoBlocked";
import { isBaoDrinkAsk, isBaoWorthQuestion, composeBaoDrinks } from "@/lib/baoResponse";
import { readBaoCustomize } from "@/lib/baoSuggestions";
import { isBaoComposed, recomposeBaoGroup, composeBaoGroupPlan } from "@/lib/baoSimulation";
import { readBaoSchedule, readBaoBareDay, baoScheduleReply, type BaoSchedule } from "@/lib/baoSchedule";
import { isBaoRestatement } from "@/lib/baoPeople";
import { servings } from "@/lib/dflAssistRecommendations";
import { pausedReason } from "@/lib/comboAvailability";
import { useRef, useEffect, useState } from "react";
import { baoKeepsHistory, writeBaoSimulationRaw, useBaoMemoryStore } from "@/store/baoSession";
import { parseBaoOrderQuestion } from "@/lib/baoOrderStatus";
import type { Product } from "@/data/products";
import { classifyBaoService, baoUnknownAnswer } from "@/lib/baoService";
import { sendBaoLearned, sendBaoTopic, sendBaoParty, sendBaoOutcome, sendBaoFeedback, sendBaoSignal } from "@/lib/baoSignalClient";
import { baoTopicOf } from "@/lib/baoSignals";
import { extractDFLIntent } from "@/lib/dflAssistRecommendations";
import { normalizeBaoSpeech, parseBaoFollowUp, parseBaoPick } from "@/lib/baoFollowUp";
import { applyAliases, plainTerm, findAnswer, unknownPaymentTerm } from "@/lib/baoKnowledge";
import { rankCatalogProducts, conceptSearch } from "@/lib/catalogSearch";
import { composeBaoAnswers, isBaoPrepay } from "@/lib/baoExperience";
import { correctQuery, catalogVocabulary } from "@/lib/catalogLexicon";
import { classifyBaoFeedback, feedbackKey, BAO_FEEDBACK_REPLY } from "@/lib/baoFeedback";
import { isCatalogDrink } from "@/lib/one/catalogDrinkPresence";
import { baoVoice, browserVoiceMemory } from "@/lib/baoVoice";
import { type BaoContext, isBaoRanked, dropFromBaoContext, baoSubjectProducts, isBaoDeliveryQuestion, parseBaoQuantityRequest, parseBaoPriceQuestion, parseBaoCompositionQuestion, parseBaoListQuestion, parseBaoIngredientQuestion, parseBaoCompareQuestion, baoDeliveryAnswer, baoQuantityAnswer, baoPriceAnswer, baoListAnswer, mergeBaoTurnWithKind, baoBrandDrinkNote, baoCompositionAnswer, EMPTY_BAO_CONTEXT, baoCompareUnknown, isBaoCouponQuestion, isBaoGreeting, isBaoThanks, baoContinuityNote } from "@/lib/baoConversation";
import { splitBaoIntents } from "@/lib/baoMultiIntent";
import { isBaoBagTotalQuestion } from "@/lib/baoBag";
import { parseBaoMine } from "@/lib/baoMine";
import { EMPTY_BAO_PLAN, DIFFERENT_SANDWICHES_RE, findBaoMentions, quoteBaoPlan, readBaoPlanTurn, isBaoPerPersonQuestion, readBaoModeStatement, readBaoPeople, readBaoBudget, readBaoMode } from "@/lib/baoPlan";
import { asksOfficialChannels } from "@/components/layout/DFLAssistHelpDesk";
import { isBaoHistoryAsk, lastMentionedProduct, recallBaoReference } from "@/lib/baoRecall";
import { Turn, PLAN_STEPS_ASIDE, currency } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoContinuity } from "@/components/layout/bao-chat/useBaoContinuity";

export function useBaoAsk(m: ReturnType<typeof useBaoContinuity>) {
  const { listed, campaign, products, shopStatus, paymentFacts, knowledge, cartUnits, user, authLoading, setOrdersAsked, turns, setTurns, setDraft, setShowAll, setHelpOpen, inputRef, catalogReady, productLookup, benefit, lastCtx, computeResults, economy, ingredientFor, factualAnswer, guidedAnswer, shownProducts, setSaved, addonsFor, needsNoChoice, ask, onAsked } = m;
  // Vários pedidos numa mensagem: um de cada vez, cada um já vendo a resposta anterior.
  const [queued, setQueued] = useState<string[]>([]);
  const addTurn = (text: string, forced?: BaoContext, part = false) => {
    let typed = text.trim().slice(0, 240);
    if (!typed) return;
    if (!forced && !part) {
      const [first, ...rest] = splitBaoIntents(typed);
      typed = first; setQueued(rest);
    }
    let value = applyAliases(forced ? typed : normalizeBaoSpeech(typed), knowledge);
    // Erro de digitação em nome de ingrediente ou item ("franco" → "frango"), só quando a palavra não existe no cardápio.
    if (!forced && catalogReady) value = value.replace(/\b(com|sem|de)\s+(\p{L}{4,})/giu, (all: string, link: string, word: string) => `${link} ${correctQuery(word, products).query}`);
    // "Voltando naquele lanche": o item de antes entra no lugar da referência.
    if (!forced && catalogReady && turns.length) value = recallBaoReference(value, lastMentionedProduct(turns, products), products) ?? value;
    const id = (turns[turns.length - 1]?.id ?? 0) + 1;
    const eventId = `bao-turn-${id}-${value}`;
    let turn: Turn;
    // Grupo corrigido por inteiro: a conta montada antes deixa de valer em toda a tela (conversa e "Sua compra").
    const restates = (said: string) => isBaoRestatement(said) && !findBaoMentions(products, said).length;
    const commit = (made: Turn) => { const next = made.plan || !made.id ? made : { ...made, plan: restates(value) ? EMPTY_BAO_PLAN : [...turns].reverse().find((item) => item.plan)?.plan }; const missed = next.kind === "help" && next.help?.action === "human" && !next.help.taught; const said = ` ${plainTerm(typed)} `; for (const lesson of [...(knowledge?.aliases ?? []).filter((item) => item.active && said.includes(` ${item.term} `)), ...(next.kind === "help" && next.help?.taught ? [findAnswer(next.text, knowledge)] : [])]) if (lesson) sendBaoLearned(lesson.term, !missed); sendBaoTopic(baoTopicOf(next.text), next.kind === "help" && next.help?.action === "human"); if (next.kind === "ask") sendBaoParty(next.ctx.people); setTurns((current) => [...current, next]); setDraft(""); setShowAll(false); setHelpOpen(false); };
    const view = (rows: Product[], text: string, extra?: Partial<Turn>) => commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "ingredient", query: value,
      ingredient: { text, rows: rows.map((product) => ({ id: product.id, name: product.name, action: "Ver", kind: "view" as const })) }, ...extra });
    const guide = (lead: string, next: string[]) => commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "greeting", note: lead, next });
    // Sacola: resposta ao vivo, antes de qualquer busca no cardápio. Com código citado, vale a resposta do cupom.
    if (!forced && isBaoBagTotalQuestion(value) && !mentionedCouponCode(value)) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "total" }); }
    if (!forced && turns.length && isBaoHistoryAsk(typed)) { sendBaoOutcome("answered"); return guide(`Nesta conversa você perguntou: ${turns.slice(-3).map((item) => `“${item.text}”`).join(", ")}.`, []); }
    // O pedido da conversa vem antes de qualquer busca: quantidades, correções e contas valem sobre o que já foi dito.
    const lastPlan = restates(value) ? EMPTY_BAO_PLAN : [...turns].reverse().find((item) => item.plan)?.plan ?? EMPTY_BAO_PLAN;
    // Agendamento e "e sábado?": continuam o assunto em vez de virar busca no cardápio.
    if (!forced) {
      const talked = turns.reduce<BaoSchedule | null>((found, item) => readBaoSchedule(item.text, found) ?? found, null);
      const previousText = turns[turns.length - 1]?.text ?? "";
      const scheduling = readBaoSchedule(value, talked && readBaoSchedule(previousText, talked) ? talked : null);
      if (scheduling) { sendBaoOutcome("answered"); return guide(baoScheduleReply(scheduling), []); }
      const day = readBaoBareDay(value);
      if (day && /\b(hor[aá]rio|horas?|abre[m]?|fecha[m]?|funciona\w*)\b/i.test(previousText)) value = `que horas vocês abrem ${day}?`;
    }
    const groupPool = () => {
      const byId = new Map(products.map((product) => [product.id, product]));
      const singles = computeResults({ ...lastCtx, people: null, budget: null, sandwichOnly: true }).map((offer) => offer.product).filter((product) => !product.bundleItems?.length && !isCatalogDrink(product) && needsNoChoice(product));
      return { singles: singles.length >= 2 ? singles : products.filter((product) => product.category !== "bebidas" && !product.bundleItems?.length && needsNoChoice(product)),
        bundles: products.filter((product) => product.bundleItems?.length && !pausedReason(product) && needsNoChoice(product)).map((product) => ({ product, portions: servings(product, byId) ?? 0 })) };
    };
    /** O que a conta já sabe (pessoas, limite) é o que as próximas perguntas usam. */
    const synced = (plan: typeof lastPlan): BaoContext => ({ ...lastCtx, people: plan.people ?? lastCtx.people, budget: plan.budget });
    if (!forced && catalogReady && isBaoComposed(lastPlan) && lastPlan.people) {
      const other = /^\s*(?:(?:tem |quero |me (?:d[aá]|mostra) )?outra (?:op[cç][aã]o|sugest[aã]o)|tem outr[oa]|outr[oa])\s*[?!.]*$/i.test(value);
      if (other) {
        const { singles, bundles } = groupPool();
        const next = recomposeBaoGroup(lastPlan.people, lastPlan.budget, singles, bundles, lastPlan.lines.map((entry) => entry.productId));
        const fits = next && (next.budget === null || quoteBaoPlan(next, products, addonsFor).subtotal <= next.budget);
        sendBaoOutcome("answered");
        if (next && fits) return commit({ id, text: typed, ctx: synced(next), voice: "", kind: "plan", plan: next, planIntent: "quote" });
        return guide("Com essas pessoas e esse limite, a que mostrei é a que atende. Se mudar o limite ou a quantidade, eu refaço.", []);
      }
    }
    // "E uma coquinha": bebida para juntar ao que está na conversa, sem refazer a sugestão.
    const extra = !forced && catalogReady && turns.length ? /^e (?:mais )?(?:(?:uma?|a|o) )?(coca|refri|refrigerante|fanta|kuat|guaran[aá]|suco|bebida)s?\b/i.exec(value)?.[1] : undefined;
    if (extra) {
      const all = products.filter((product) => product.disponivel !== false && isCatalogDrink(product));
      const wanted = /refri|refrigerante|bebida/i.test(extra) ? all : baoSubjectProducts(all, extra);
      if (wanted.length) { sendBaoOutcome("answered"); return view(wanted.slice(0, 6), "Para acompanhar, tenho estas. Toque na que quiser:"); }
    }
    // Perguntas sobre a própria pessoa ou a agenda publicada vêm antes de preço e busca.
    const mine = forced ? null : parseBaoMine(typed);
    if (mine) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "mine", mine }); }
    // Combo pedido pelo nome e fora por falta de um item: explica e mostra saídas, antes de qualquer outra leitura.
    const blocked = !forced && catalogReady ? baoBlockedCombo(value, listed, readBaoBudget(value) ?? lastPlan.budget ?? lastCtx.budget) : null;
    if (blocked) { sendBaoOutcome("answered"); return view(blocked.rows, blocked.text); }
    if (!forced && catalogReady) {
      // "Qual desses vale mais a pena?": compara o que está na tela, com critérios que a pessoa troca.
      if (isBaoWorthQuestion(value)) {
        const single = (list: readonly Product[]) => list.filter((product) => product.disponivel !== false && !product.bundleItems?.length && !isCatalogDrink(product));
        // Sem nada na tela, compara o que o contexto atende; sem contexto, os lanches mais em conta.
        const named = single(findBaoMentions(products, value).flatMap((mention) => mention.candidates.slice(0, 1)));
        const shown = named.length >= 2 ? named : single(shownProducts()), found = shown.length >= 2 ? shown : single(computeResults(lastCtx).map((offer) => offer.product));
        const ids = (found.length >= 2 ? found : single(products).filter((product) => /lanches|tradicionais|artesanais/.test(product.category)).sort((a, b) => a.price - b.price)).map((product) => product.id).slice(0, 4);
        // Falando de combos, "qual vale mais a pena" compara os combos da tela, não lanches soltos.
        const onTable = shownProducts().filter((product) => product.bundleItems?.length);
        const group = lastCtx.comboOnly || (lastCtx.people ?? 0) > 1;
        const combos = onTable.length > 1 ? onTable : group ? computeResults(lastCtx).map((offer) => offer.product).filter((product) => product.bundleItems?.length).slice(0, 4) : [];
        if (named.length < 2 && combos.length > 1 && (group || single(shownProducts()).length < 2)) {
          const byId = new Map(products.map((product) => [product.id, product]));
          const each = (product: Product) => product.price / Math.max(1, servings(product, byId) ?? 1);
          const ranked = [...combos].sort((a, b) => each(a) - each(b));
          sendBaoOutcome("answered");
          return view(ranked, `Pela conta por lanche, o ${ranked[0].name} compensa mais: ${currency(each(ranked[0]))} cada.`);
        }
        if (ids.length >= 2) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "worth", ids }); }
      }
      // Ajuste do item em conversa ("coloca ovo e tira o tomate") e bebida dentro do que sobrou.
      const talking = ["ask", "plan", "price", "compare"].includes(turns[turns.length - 1]?.kind ?? "");
      const budget = lastPlan.budget ?? lastCtx.budget;
      const hasPositionalSpeech = /\b(1[ºo°]|2[ºo°]|3[ºo°]|primeir[oa]|segund[oa]|terceir[oa]|todos(?:\s+os\s+lanches)?|ambos(?:\s+os\s+lanches)?|n?os\s+dois(?:\s+lanches)?|n?as\s+duas(?:\s+lanches)?|os\s+dois|as\s+duas)(?!\w)/i.test(value);
      const custom = talking && !hasPositionalSpeech && !lastPlan.pendingUnit ? readBaoCustomize(value, { ...lastPlan, budget }, shownProducts(), addonsFor) : null;
      if (custom) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "plan", plan: custom, planIntent: "correction", previousTotal: lastPlan.lines.length ? quoteBaoPlan(lastPlan, products, addonsFor).subtotal : undefined }); }
      if (talking && lastPlan.lines.length && lastPlan.budget !== null && isBaoDrinkAsk(value) && !findBaoMentions(products, value).length) {
        sendBaoOutcome("answered");
        const first = composeBaoDrinks(lastPlan, products, addonsFor).options?.[0];
        return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "plan", plan: first?.plan ?? lastPlan, planIntent: "selection", drinkAsk: true, drinkBase: lastPlan, choice: first?.key });
      }
    }
    if (!forced && catalogReady && !PLAN_STEPS_ASIDE.has(classifyBaoService(value) ?? "") && !parseBaoOrderQuestion(value)
      // "Esquece o orçamento" é tratado abaixo, para a conta não continuar presa ao limite antigo.
      && parseBaoFollowUp(value)?.type !== "dropBudget"
      // Pergunta sobre um código de cupom, sem citar item, não é mudança no pedido da conversa.
      && !(mentionedCouponCode(value) && !findBaoMentions(products, value).length)) {
      const read = readBaoPlanTurn(lastPlan, value, products, shownProducts().map((product) => product.id), ["plan", "compare", "price"].includes(turns[turns.length - 1]?.kind ?? ""));
      // Mudou só quem vai comer ou o limite numa montagem do Bão: monta de novo com os dados de agora.
      if (isBaoComposed(lastPlan) && read.plan.people && !read.changed.includes("items") && (read.changed.includes("people") || read.changed.includes("budget")) && read.intent !== "per_person") {
        const { singles, bundles } = groupPool();
        const next = recomposeBaoGroup(read.plan.people, read.plan.budget, singles, bundles);
        if (next) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: synced(next), voice: "", kind: "plan", plan: { ...next, mode: read.plan.mode }, planIntent: "quote" }); }
      }
      if (read.intent === "price" && read.price) {
        sendBaoOutcome("answered");
        return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "price", price: read.price, plan: read.plan });
      }
      if (read.intent === "compare" && read.compare) {
        const found = read.compare.map((productId) => productLookup.get(productId)).filter((product): product is Product => Boolean(product));
        if (found.length >= 2) { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "compare", pair: [found[0].id, found[1].id], plan: read.plan }); }
      } else if (read.intent && read.intent !== "price" && (read.plan.lines.length || read.ambiguous)) {
        sendBaoOutcome("answered");
        const previousTotal = read.intent === "correction" && lastPlan.lines.length ? quoteBaoPlan(lastPlan, products, addonsFor).subtotal : undefined;
        return commit({ id, text: typed, ctx: synced(read.plan), voice: "", kind: "plan", plan: read.plan, planIntent: read.intent, ambiguous: read.ambiguous, previousTotal, unhandled: read.unhandled });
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
        // Com um pedido já montado na conversa, "bota na sacola" é o botão dele: nada entra sem o toque do cliente.
        if (follow.ask === "take" && turns[turns.length - 1]?.kind === "plan") return guide("Está pronto: toque em “Adicionar à sacola” no pedido acima. Nada entra sem o seu toque.", []);
        if (follow.ask === "take") return view([item], `Boa escolha! Toque no ${item.name} para montar do seu jeito.`);
        value = follow.ask === "price" ? `quanto custa ${item.name}` : follow.ask === "composition" ? `o que vem no ${item.name}` : `${item.name} tem ${follow.term}`;
      } else if (follow.type === "cheapest") {
        const pool = [...shown].sort((a, b) => a.price - b.price);
        if (pool.length > 1) return view(pool, `O mais em conta desses é o ${pool[0].name}, por ${currency(pool[0].price)}.`);
        value = "mais barato";
      } else if (follow.type === "without") {
        const selected = lastPlan.lines.length === 1 ? productLookup.get(lastPlan.lines[0].productId) : shown.length === 1 ? shown[0] : undefined;
        if (!selected) return guide("De qual item você quer tirar? Me diga o nome.", ["Ver lanches", "Combos"]);
        const matches = lastPlan.lines.map((line, index) => (line.productId === selected.id ? index : -1)).filter((index) => index >= 0);
        if (lastPlan.lines.length && matches.length !== 1) return guide("Qual unidade você quer personalizar? Confira os itens do pedido.", []);
        const index = matches[0];
        const prior = index === undefined ? { productId: selected.id, quantity: 1, without: [] as string[] } : lastPlan.lines[index];
        if (prior.quantity > 1) return guide("Em qual unidade você quer retirar? Personalize cada unidade separadamente.", []);
        const incomingTerms = [
          ...extractDFLIntent(value).excludedTerms.filter((term) => !/^(nele|nela|dele|dela|desse|dessa|nesse|nessa)$/.test(term)),
          ...(follow.terms ?? [follow.term]),
        ];
        const updated = { ...prior, without: [...new Set([...prior.without, ...incomingTerms])] };
        const plan = { ...lastPlan, lines: index === undefined ? [updated] : lastPlan.lines.map((line, i) => (i === index ? updated : line)) };
        return commit({ id, text: typed, ctx: synced(plan), voice: "", kind: "plan", plan, planIntent: "correction" });
      } else if (follow.type === "dropBudget") {
        const ctx = dropFromBaoContext(lastCtx, "budget");
        const note = lastCtx.budget !== null || lastPlan.budget !== null ? "Tirei o limite de valor." : undefined;
        if (lastPlan.lines.length) {
          const people = readBaoPeople(value) ?? lastPlan.people;
          const { singles, bundles } = groupPool();
          const plan = (isBaoComposed(lastPlan) && people ? recomposeBaoGroup(people, null, singles, bundles) : null) ?? { ...lastPlan, budget: null, people };
          return commit({ id, text: typed, ctx: { ...ctx, people: plan.people ?? ctx.people }, voice: "", kind: "plan", plan, planIntent: "correction", note });
        }
        return commit({ id, text: typed, ctx, voice: "", kind: "ask", note });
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
        { sendBaoOutcome("answered"); return commit({ id, text: typed, ctx: lastCtx, voice: "", kind: "discover" }); }
      }
    }
    const base = { id, text: typed, ctx: lastCtx, voice: "", ...(value !== typed ? { query: value } : {}) };
    if (!forced && classifyBaoService(value) === "delivery_time" && readBaoMode(value) === "pickup" && !parseBaoOrderQuestion(value)?.code)
      return guide("Para retirada, não tenho um horário confirmado antes do pedido. Depois de pedir, o andamento mostra quando estiver pronto no balcão.", ["Ver lanches", "Onde fica a loja?"]);
    if (!forced && classifyBaoService(value) === "delivery_fee" && !(shopStatus.confirmed === true && shopStatus.mode === "platforms_pickup_only")) { sendBaoOutcome("answered"); return commit({ ...base, kind: "fee" }); }
    // "Tem Uai?": pergunta pelo nome de um item, não por um ingrediente.
    const asksName = !forced && catalogReady ? /^(?:voc[eê]s? )?(?:t[eê]m|vende[m]?) (?:o |a |um |uma )?([^?!.]+?)[?!.\s]*$/i.exec(value)?.[1] : undefined;
    const byName = asksName ? products.find((product) => product.disponivel !== false && plainTerm(product.name) === plainTerm(asksName)) : undefined;
    if (byName) { sendBaoOutcome("answered"); return view([byName], `Tem, sim! ${byName.name} sai por ${currency(byName.price)}.`); }
    // "quero o Uai" ou só o nome de um item ("coca"): mostra o item, sem transformar o nome em ingrediente.
    if (!forced && catalogReady) {
      const picked = parseBaoPick(value);
      const exact = picked ? baoSubjectProducts(products, picked) : [];
      if (exact.length === 1 && exact[0].name.toLowerCase().includes(picked!.toLowerCase())) return view(exact, `Boa escolha! ${exact[0].name} sai por ${currency(exact[0].price)}.`);
      const drinkName = value.replace(/^(?:e )?(?:(?:mais )?(?:uma?|a|o) )?/i, "");
      const drinks = drinkName.split(/\s+/).length <= 3 ? baoSubjectProducts(products.filter((product) => product.disponivel !== false && isCatalogDrink(product)), drinkName) : [];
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
    else if (!forced && (mentionedCouponCode(value) || (isBaoCouponQuestion(value) && !help))) turn = { ...base, kind: "coupon" };
    else if (help) { turn = { ...base, kind: "help", help, note: guestOrderNote }; sendBaoOutcome(unknownPayment ? "unknown" : help.action === "human" ? "handoff" : "answered"); }
    else if (!forced && asksOfficialChannels(value)) turn = { ...base, kind: "channels", voice: baoVoice("discovery", "info", browserVoiceMemory(), Math.random, eventId) };
    else if (!forced && (isBaoGreeting(value) || isBaoThanks(value))) turn = { ...base, kind: "greeting" };
    else {
      const words = catalogReady ? catalogVocabulary(products) : null;
      const inMenu = words ? (word: string) => words.has(word) || words.has(word.replace(/s$/, "")) || correctQuery(word, products).changed : undefined;
      const merged = forced ? { ctx: forced, kind: "change" as const } : mergeBaoTurnWithKind(lastCtx, value, inMenu);
      const note = [merged.kind === "new" ? baoContinuityNote(lastCtx, merged.ctx) : undefined, catalogReady ? baoBrandDrinkNote(value, products) : null].filter(Boolean).join(" ") || undefined;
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
        else if (free && !known) { const asked = value.match(/^\s*(?:voc[eê]s?\s+)?(?:tem|t[eê]m|vende[m]?|faz(?:em)?)\s+(?:um |uma )?([^?.!]{3,40})/i)?.[1]?.trim(); turn = { ...base, kind: "help", help: baoUnknownAnswer(asked ?? (ctx.terms.length === 1 ? ctx.terms[0] : null)) }; sendBaoSignal("unanswered", ctx.terms.length === 1 ? ctx.terms[0] : value); sendBaoOutcome("unknown"); }
      }
    }
    // Grupo com orçamento e sem outro critério: a resposta é uma montagem que o cliente ajusta (um por pessoa).
    if (!forced && turn.kind === "ask" && catalogReady) {
      const ctx = turn.ctx;
      const impliedPeople = ctx.people ?? (/\b(mim e|esposa|esposo|marido|namorad[oa]|casal|cada um|dois|duas|2)\b/i.test(value) ? 2 : 0);
      const wantsDifferent = DIFFERENT_SANDWICHES_RE.test(value) && impliedPeople >= 2;
      if (wantsDifferent) {
        const { singles } = groupPool();
        const count = Math.min(impliedPeople, singles.length);
        const sortedSingles = [...singles].sort((a, b) => a.price - b.price);
        const chosenFood = sortedSingles.slice(0, count);
        if (chosenFood.length >= 2) {
          const allDrinkMentions = findBaoMentions(products, value).filter((mention) => mention.candidates.some((product) => isCatalogDrink(product)));
          const drinkMentions = allDrinkMentions.filter((mention) => !mention.unavailableSize && mention.candidates.length === 1 && isCatalogDrink(mention.candidates[0]));
          const unresolvedDrinks = allDrinkMentions.filter((mention) => Boolean(mention.unavailableSize) || mention.candidates.length > 1).map((mention) => ({
            said: "bebida",
            quantity: mention.quantity ?? 1,
            options: mention.candidates.filter((product) => isCatalogDrink(product)).slice(0, 6).map((product) => product.id),
            ...(mention.unavailableSize ? { unavailableSize: mention.unavailableSize } : {}),
          }));
          const lines = [
            ...chosenFood.map((product) => ({ productId: product.id, quantity: 1, without: [] as string[] })),
            ...drinkMentions.map((mention) => ({ productId: mention.candidates[0].id, quantity: mention.quantity ?? 1, without: [] as string[] })),
          ];
          turn = {
            ...turn,
            kind: "plan",
            note: undefined,
            plan: { lines, mode: lastPlan.mode, budget: ctx.budget, people: impliedPeople, ...(unresolvedDrinks.length ? { pending: unresolvedDrinks } : {}) },
            ...(unresolvedDrinks.length ? { ambiguous: unresolvedDrinks[0] } : {}),
            planIntent: "quote",
          };
        }
      } else if (ctx.people && ctx.budget !== null && !ctx.comboOnly && !ctx.drinksOnly && !ctx.withDrink && !ctx.perPerson && !ctx.terms.length && !ctx.excluded.length && ctx.sort === "relevance") {
        const { singles, bundles } = groupPool();
        const fit = composeBaoGroupPlan(singles, ctx.people, ctx.budget, bundles);
        const plan = fit && recomposeBaoGroup(ctx.people, ctx.budget, singles, bundles);
        if (plan) turn = { ...turn, kind: "plan", note: undefined, plan, planIntent: "quote" };
      }
    }
    commit(turn);
  };
  useEffect(() => {
    if (!queued.length) return;
    const [first, ...rest] = queued;
    setQueued(rest); addTurn(first, undefined, true);
  }, [turns.length]);
  const asked = useRef("");
  useEffect(() => {
    if (!ask || !catalogReady || asked.current === ask) return;
    asked.current = ask; addTurn(ask); onAsked?.();
  }, [ask, catalogReady]);
  const [keepHistory, setKeepHistory] = useState(() => typeof window === "undefined" || baoKeepsHistory());
  // "Nova conversa" não perde nada por engano: dá para desfazer até começar outra.
  const [discarded, setDiscarded] = useState<Record<string, unknown> | null>(null);
  const restart = () => { setQueued([]); writeBaoSimulationRaw(null); setSaved(null); setDiscarded(useBaoMemoryStore.getState().values); useBaoMemoryStore.getState().reset(); setHelpOpen(false); inputRef.current?.focus(); };
  const undoRestart = () => { if (!discarded) return; useBaoMemoryStore.setState({ values: discarded }); setDiscarded(null); };

  return { ...m, addTurn, keepHistory, setKeepHistory, discarded, restart, undoRestart };
}
