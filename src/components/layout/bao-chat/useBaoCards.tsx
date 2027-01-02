"use client";

/** Respostas de produto, composição, modalidade e pedido. */
import { baoSummary } from "@/lib/baoResponse";
import { BaoProduct } from "@/components/ui/bao/BaoProduct";
import { type BaoSuggestion, suggestBaoNext } from "@/lib/baoSuggestions";
import { BaoBox, BaoPrimary } from "@/components/ui/bao/BaoKit";
import { ChevronRight, Info, CircleCheck, SlidersHorizontal } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import type { ProductIntent } from "@/store/ui";
import { type BaoOrderQuestion, describeBaoOrders } from "@/lib/baoOrderStatus";
import { BaoOrderCardView } from "@/components/layout/DFLAssistOrder";
import type { Product } from "@/data/products";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { type BaoFamily, baoFrame, baoOpener, DEFAULT_BAO_VOICE } from "@/lib/baoTone";
import { baoContents } from "@/lib/baoOffers";
import { EMPTY_BAO_CONTEXT, parseBaoQuantityRequest, parseBaoIngredientQuestion, baoDiscoveryFollowUps, baoIngredientList, BAO_ALLERGY_NOTE } from "@/lib/baoConversation";
import { quoteBaoPlan, type BaoPlan } from "@/lib/baoPlan";
import { setPreferredDeliveryMode } from "@/lib/checkoutDraft";
import { BaoCollection } from "@/components/layout/DFLAssistPlan";
import styles from "@/components/layout/DFLAssist.module.css";
import { currency, Turn } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoAsk } from "@/components/layout/bao-chat/useBaoAsk";

export function useBaoCards(m: ReturnType<typeof useBaoAsk>) {
  const { products, knowledge, openProduct, cartUnits, customerOrders, turns, setTurns, expandedAnswers, setExpandedAnswers, productLookup, liveIngredient, addonsFor, addTurn, onOpenCart, onOpenOrders, onClose } = m;
  const runSuggestion = (suggestion: BaoSuggestion) => {
    if (!suggestion.plan) { addTurn(suggestion.text ?? suggestion.label); return; }
    const before = [...turns].reverse().find((item) => item.plan)?.plan;
    const previousTotal = before?.lines.length ? quoteBaoPlan(before, products, addonsFor).subtotal : undefined;
    const plan = suggestion.plan;
    setTurns((current) => [...current, { id: (current[current.length - 1]?.id ?? 0) + 1, text: suggestion.label, ctx: { ...(current[current.length - 1]?.ctx ?? EMPTY_BAO_CONTEXT), budget: plan.budget, people: plan.people }, voice: "", kind: "plan", plan, planIntent: "correction", previousTotal }]);
  };
  const suggestionRow = (plan: BaoPlan, alternative?: Product) => {
    const list = suggestBaoNext({ plan, products, addonsFor, alternative, used: turns.map((turn) => turn.text) });
    return list.length ? <div className={styles.chips} role="group" aria-label="Para continuar">{list.map((item) => <button type="button" className={styles.chip} key={item.key} onClick={() => runSuggestion(item)}>{item.label}<ChevronRight size={15} aria-hidden="true" /></button>)}</div> : null;
  };
  const productCard = (product: Product, voice = "", intent?: ProductIntent, hero?: { line: string | null; over?: boolean; off?: readonly string[] }) => {
    const discount = typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && product.oldPrice > product.price ? product.oldPrice - product.price : 0;
    const bundle = product.bundleItems ?? [];
    // Composição só é descrita quando todos os componentes existem e estão disponíveis no catálogo confirmado.
    const composed = bundle.length > 0 && bundle.every((component) => Number.isInteger(component.quantity) && component.quantity > 0 && productLookup.get(component.productId)?.disponivel !== false && productLookup.has(component.productId));
    const summary = (hero && !bundle.length && baoSummary(product, hero.off)) || baoContents(product, productLookup, hero?.off) || (bundle.length ? "Combo" : product.category === "bebidas" ? "Bebida" : "Lanche ou acompanhamento");
    return <BaoProduct key={product.id} variant="feature" title={product.name} price={currency(product.price)}
      media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="84px" /> : undefined}
      notes={<><small>{summary}</small>
        {hero?.off?.length ? <small className={styles.offNote}>Sem {hero.off.join(", ").toLocaleLowerCase("pt-BR")}</small> : null}
        {hero?.line && <small className={styles.fits} data-bao-budget data-over={hero.over ? "true" : undefined}>{hero.over ? <Info size={14} aria-hidden="true" /> : <CircleCheck size={14} aria-hidden="true" />}{hero.line}</small>}
        {discount > 0 && <small className={styles.saving}>{voice ? `${voice} · ` : ""}De {currency(product.oldPrice as number)} · economia de {currency(discount)}</small>}</>}
      action={{ label: bundle.length ? "Ver combo" : product.category === "bebidas" ? "Ver bebida" : "Personalizar lanche", onClick: () => openProduct(product, intent), aria: `Abrir detalhes de ${product.name}` }}>
      {composed && <details className={styles.composition}><summary>Ver ingredientes de cada item</summary>
        <ul>{bundle.map((component, index) => {
          const item = productLookup.get(component.productId);
          return <li key={`${component.productId}-${index}`}><strong>{component.quantity}× {item?.name ?? "Item não identificado"}</strong>
            <span>{item?.detailsItems?.filter(Boolean).join(" · ") || item?.description?.trim() || "Consulte os ingredientes com a loja."}</span></li>;
        })}</ul>
        {product.includedExtras && <p className={styles.note}>Acompanha: {product.includedExtras}</p>}
        <p className={styles.note}>Confira os ingredientes e adicionais ao escolher o lanche.</p>
      </details>}
    </BaoProduct>;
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
    {latest && follow && <div className={styles.refine}><span>Quer refinar sua escolha?</span><div className={styles.chips}>{follow.chips.slice(0, 3).map((chip) => <button type="button" className={styles.chip} key={chip.label} onClick={() => addTurn(chip.ask)}>{chip.label}</button>)}</div></div>}
    {!answer.collection && (expandedAnswers.has(turn.id) ? answer.rows : answer.rows.slice(0, 3)).map((row) => { const product = productLookup.get(row.id); if (!product) return null; const combo = Boolean(product.bundleItems?.length);
      return <BaoProduct key={row.id} variant="row" media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="52px" /> : undefined} title={product.name} price={currency(product.price)} notes={row.detail ? <small>{row.detail}</small> : null}
        action={row.kind === "personalize"
          ? { label: <><SlidersHorizontal size={16} aria-hidden="true" />Personalizar</>, onClick: () => openProduct(product, intentOf(turn, true)), aria: `Personalizar ${product.name}` }
          : { label: combo ? "Ver combo" : product.category === "bebidas" ? "Ver bebida" : "Ver lanche", onClick: () => openProduct(product), aria: `Abrir detalhes de ${product.name}` }} />; })}
    {!answer.collection && answer.rows.length > 3 && !expandedAnswers.has(turn.id) && <button type="button" className={styles.more} aria-expanded="false" onClick={() => setExpandedAnswers((current) => new Set(current).add(turn.id))}>Ver mais {answer.rows.length - 3} {answer.rows.length - 3 === 1 ? "opção" : "opções"}</button>}
    {answer.openId && <div className={styles.chips}><button type="button" className={styles.chip} onClick={() => { const product = productLookup.get(answer.openId!); if (product) openProduct(product, answer.openLabel === "Deixar observação" ? intentOf(turn, false) : undefined); }}>{answer.openLabel ?? "Ver ingredientes"}</button></div>}
    {answer.allergyNote && showNote && <p className={styles.fineprint}>{BAO_ALLERGY_NOTE}</p>}
  </div>; };
  const renderMode = (mode: "pickup" | "delivery") => { const pickup = mode === "pickup";
    return <div className={styles.say} role="status">
      <p className={styles.lead}>{pickup ? "Tudo certo! Você prefere retirar seu pedido na loja." : "Combinado: você prefere receber em casa."}</p>
      <BaoBox><p className={styles.modeCopy}><strong>{pickup ? "Retirada na loja" : "Entrega"}</strong><small>{pickup ? "Sem taxa de entrega" : "A taxa depende do bairro e entra ao finalizar"}</small></p>
        <BaoPrimary onClick={() => { setPreferredDeliveryMode(mode); if (cartUnits > 0) onOpenCart?.(); else onClose?.(); }}>{cartUnits > 0 ? `Continuar com ${pickup ? "retirada" : "entrega"}` : "Ver o cardápio"}</BaoPrimary></BaoBox>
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

  return { ...m, runSuggestion, suggestionRow, productCard, framed, opener, renderIngredient, renderMode, renderOrder };
}
