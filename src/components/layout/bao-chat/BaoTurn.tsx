"use client";

/** Uma fala do cliente e a resposta do Bão para ela. */
import { composeBaoPayment, composeBaoPixHow, composeBaoPickup, composeBaoDiscovery, composeBaoWorth } from "@/lib/baoResponse";
import { BaoResponseView } from "@/components/ui/bao/BaoResponseView";
import { ThumbsUp, ThumbsDown, UtensilsCrossed } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import type { Product } from "@/data/products";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { baoSmallTalk } from "@/lib/baoTone";
import { isBaoThanks, describeBaoContext } from "@/lib/baoConversation";
import { DFLAssistMine } from "@/components/layout/DFLAssistMine";
import { DFLAssistHelpDesk } from "@/components/layout/DFLAssistHelpDesk";
import styles from "@/components/layout/DFLAssist.module.css";
import { Turn } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";
import { BaoBagAnswer } from "./BaoBagAnswer";

export function BaoTurn({ model, turn, index }: { model: ReturnType<typeof useBaoPlanCards>; turn: Turn; index: number }) {
  const { products, listed, knowledge, openProduct, storeProfile, turns, lastRef, catalogReady, productLookup, results, economy, openOrder, liveHelp, rated, rate, addTurn, runSuggestion, productCard, opener, renderIngredient, renderMode, renderOrder, renderPlan, renderPrice, renderFee, renderCompare, renderCoupon, renderDelivery, renderAsk, onOpenCart, onOpenOrders, onTour, ask, cartItems, liveIngredient, shopStatus } = model;
  const firstNoteIndex = turns.findIndex((turn) => turn.kind === "ingredient" && turn.ingredient?.allergyNote);
  const lastOrderIndex = turns.reduce((found, turn, index) => (turn.kind === "order" ? index : found), -1);
  const lastPlanIndex = turns.reduce((found, turn, index) => (turn.kind === "plan" ? index : found), -1);
  const planIsActive = lastPlanIndex >= 0 && turns.slice(lastPlanIndex + 1).every((item) => item.kind === "bag");
  const knownOrderCode = openOrder ? String(openOrder.id ?? "").slice(-6).toUpperCase() || null : null;
  const callbacks = { onTour: () => onTour?.(), onOpenCart: () => onOpenCart?.(), onOpenOrders: () => onOpenOrders?.() };
  const isLast = index === turns.length - 1;
  const pickupOnly = shopStatus.confirmed === true && shopStatus.mode === "platforms_pickup_only";
  // Sacola vazia não ganha botão "Ver sacola" numa dúvida de pagamento.
  const helpFor = (turn: Turn) => { const answer = liveHelp(turn); return answer?.topic === "payment" && answer.action === "cart" && !cartItems.length ? { ...answer, action: "none" as const } : answer; };
  // Próximo passo ligado ao que acabou de ser respondido; agradecimento e assunto resolvido não pedem mais nada.
  const nextSteps = (turn: Turn): string[] => {
    if (turn.next) return turn.next;
    if (turn.kind === "ask" && turn.ctx.drinksOnly) return ["Ver lanches", "Combos"];
    if (turn.kind === "ingredient") { const answer = liveIngredient(turn); if (answer?.contains) return []; const rows = answer?.rows.length ?? 0;
      if (answer?.rows.some((row) => productLookup.get(row.id)?.category === "bebidas")) return ["Ver lanches", "Combos"];
      return rows === 1 ? ["O que vem nele?", "Tem bebida?"] : rows > 1 ? ["Tem bebida?", "Combos"] : ["Ver lanches", "Falar com atendente"]; }
    if (turn.kind === "help") { const answer = liveHelp(turn); if (answer && /não achei|não entendi/i.test(answer.title)) return ["Ver lanches", "Combos", "Promoções"];
      // Atendimento não vira vitrine: só o que continua o mesmo assunto.
      return []; }
    if (turn.kind === "coupon" || turn.kind === "channels") return [];
    if (turn.kind === "greeting" && !isBaoThanks(turn.text)) return ["Para 2 pessoas", "Combos", "Promoções"];
    return [];
  };
  return <div className={styles.turn} ref={isLast ? lastRef : undefined} data-bao-context={turn.kind === "ask" ? describeBaoContext(turn.ctx) : undefined}>
    {turn.kind !== "bag" && <div className={styles.you}>{turn.text}</div>}
    {turn.note && turn.kind !== "bag" && <p className={turn.kind === "greeting" || turn.kind === "feedback" ? styles.lead : styles.why}>{turn.note}</p>}
    {turn.kind === "help" && !/pix|pag|cancel|problema|erro|não achei|não entendi|alerg/i.test(liveHelp(turn)?.title ?? "erro") && opener("help", turn.id)}
    {turn.kind === "help" && (() => {
      const answer = helpFor(turn);
      if (answer?.topic === "payment" && answer.methods?.length && !answer.taught) return <BaoResponseView response={composeBaoPayment(answer.methods, { yes: answer.title === "Aceitamos, sim!", pickupOnly, notes: answer.caution })}
        onAction={isLast ? (action) => addTurn(action.label) : undefined} />;
      const said = turn.text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const follow = isLast ? (action: { label: string }) => addTurn(action.label) : undefined;
      // Perguntas de "como" e de retirada respondem ao que foi perguntado, na mesma fundação.
      if (!answer?.taught && /\b(como (e que )?(pago|pagar|funciona)|como fac\w+ o pix)\b.*\bpix\b|\bpagar (pelo|com|no) pix\b/.test(said) && /\bcomo\b/.test(said) && !/\b(ja|confirmou|comprovante)\b/.test(said)) return <BaoResponseView response={composeBaoPixHow()} onAction={follow} />;
      if (!answer?.taught && /\b(posso|pode|da pra|da para|como|quero)\b.*\b(retirar|buscar)\b/.test(said) && !/\bpedido\b/.test(said)) return <BaoResponseView response={composeBaoPickup([storeProfile.street, storeProfile.district].filter(Boolean).join(", "))} onAction={follow} />;
      return <DFLAssistHelpDesk query={turn.text} answer={answer} orderCode={knownOrderCode} {...callbacks} />;
    })()}
    {turn.kind === "help" && isLast && <div className={styles.helped} role="group" aria-label="Avaliar a resposta">{rated === turn.id ? <span>Obrigado por avisar!</span> : <><span>Isso ajudou?</span><button type="button" aria-label="Sim" onClick={() => rate(turn.id, "helped")}><ThumbsUp size={15} aria-hidden="true" /></button><button type="button" aria-label="Não" onClick={() => rate(turn.id, "not_helped")}><ThumbsDown size={15} aria-hidden="true" /></button></>}</div>}
    {turn.kind === "channels" && <DFLAssistHelpDesk query={turn.text} voice={turn.voice} {...callbacks} />}
    {turn.kind === "order" && turn.order && (index === lastOrderIndex ? renderOrder(turn.order, turn.id) : <p className={styles.why}>A situação atualizada do pedido está mais abaixo.</p>)}
    {turn.kind === "ingredient" && turn.ingredient && renderIngredient(turn, index === firstNoteIndex)}
    {turn.kind === "bag" && <div className={styles.say} role="status"><p className={styles.lead}>{turn.note}</p></div>}
    {turn.kind === "total" && <BaoBagAnswer onOpenCart={onOpenCart} />}
    {turn.kind === "compare" && turn.pair && renderCompare(turn.pair, turn.ctx.excluded)}
    {turn.kind === "discover" && (() => {
      const response = composeBaoDiscovery(products);
      const product = response?.primary ? productLookup.get(response.primary) : undefined;
      if (!response || !product) return <p className={styles.why}>Quantas pessoas vão comer? Com isso eu já separo uma opção.</p>;
      return <BaoResponseView response={response} primary={isLast ? productCard(product) : null} onAction={isLast ? runSuggestion : undefined} />;
    })()}
    {turn.kind === "worth" && (() => {
      const found = (turn.ids ?? []).map((item) => productLookup.get(item)).filter((product): product is Product => Boolean(product));
      const response = composeBaoWorth(found, { budget: turn.ctx.budget, people: turn.ctx.people });
      const gone = found.filter((product) => product.disponivel === false).map((product) => product.name);
      if (!catalogReady) return <p className={styles.why}>Aguardando o cardápio para comparar.</p>;
      return response ? <BaoResponseView response={gone.length ? { ...response, caveat: `${gone.join(", ")} ficou indisponível e saiu da comparação.` } : response} lookup={(productId) => productLookup.get(productId)}
        onAction={isLast ? (action) => addTurn(action.key === "duo" ? "montar para 2 pessoas" : "Ver lanches") : undefined} media={(productId) => { const product = productLookup.get(productId); return product?.image ? <CatalogThumb product={product} alt="" sizes="88px" /> : <UtensilsCrossed size={22} aria-hidden="true" />; }} onOpen={(productId) => { const product = productLookup.get(productId); if (product) openProduct(product); }} /> : <p className={styles.why}>Essas opções mudaram no cardápio. Pergunte de novo para eu comparar.</p>;
    })()}
    {turn.kind === "coupon" && renderCoupon(turn.text)}
    {turn.kind === "mode" && turn.mode && renderMode(turn.mode)}
    {turn.kind === "mine" && turn.mine && <DFLAssistMine kind={turn.mine} text={turn.text} products={listed} catalogReady={catalogReady} onOpen={openProduct} />}
    {turn.kind === "plan" && turn.plan && renderPlan(turn, isLast || (planIsActive && index === lastPlanIndex))}
    {turn.kind === "price" && turn.price && renderPrice(turn.price)}
    {turn.kind === "fee" && renderFee(turn.text, Boolean(isLast))}
    {turn.kind === "delivery" && turn.econ && (economy ? renderDelivery(isLast ? economy : turn.econ) : <p className={styles.why}>A situação da entrega grátis está na sua sacola.</p>)}
    {turn.kind === "feedback" && <div className={styles.say} role="status">{turn.feedback === "reclamacao" && <div className={styles.chips}>
      <button type="button" className={styles.chip} onClick={onOpenOrders}>Abrir Meus Pedidos</button>
      <a className={styles.chip} href={businessWhatsAppUrl("Olá! Quero falar sobre um pedido da Da Família Lanches.")} target="_blank" rel="noopener noreferrer">Falar com a equipe</a>
    </div>}</div>}
    {turn.kind === "greeting" && <div className={styles.say} role="status">{turn.note ? null : (([title, body]) => <><strong>{title}</strong><p>{body}</p></>)(baoSmallTalk(isBaoThanks(turn.text) ? "thanks" : "hello", knowledge?.voice))}</div>}
    {turn.kind === "ask" && renderAsk(turn, results[index] ?? [], isLast)}
    {isLast && nextSteps(turn).length > 0 && <div className={styles.chips} role="group" aria-label="Para continuar">{nextSteps(turn).map((step) => <button type="button" className={styles.chip} key={step} onClick={() => addTurn(step)}>{step}</button>)}</div>}
  </div>;
}
