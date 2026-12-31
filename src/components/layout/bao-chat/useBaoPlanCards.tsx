"use client";
import { matchesBaoExclusion } from "@/lib/dflAssistRecommendations";

/** Respostas de conta, comparação, preço, taxa, cupom e busca. */
import { pausedReason } from "@/lib/comboAvailability";
import { composeBaoDrinks, composeBaoFee, baoHighlights } from "@/lib/baoResponse";
import { BaoProduct } from "@/components/ui/bao/BaoProduct";
import { BaoResponseView } from "@/components/ui/bao/BaoResponseView";
import { BaoAnswer, BaoSection, BaoBox, BaoPrimary, BaoLeftover } from "@/components/ui/bao/BaoKit";
import { useEffect, useState } from "react";
import { baoGroupNext } from "@/lib/baoGroupNext";
import { Tag, Wallet, Lightbulb, SlidersHorizontal } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import type { ProductIntent } from "@/store/ui";
import type { Product } from "@/data/products";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { baoPhrase } from "@/lib/baoTone";
import { mentionedCouponCode, rememberedCoupon } from "@/lib/couponCart";
import { BaoCouponAnswer } from "./BaoCouponAnswer";
import { baoContents, baoBudgetLine, baoHeadline, baoLead, baoReason, baoAlternative } from "@/lib/baoOffers";
import { isCatalogDrink } from "@/lib/one/catalogDrinkPresence";
import { baoCompareProducts, baoCompareSummary, baoRemovableFor, type BaoEconomy, type BaoContext, hasBaoConstraint, dropFromBaoContext, BAO_ALLERGY_NOTE, diagnoseBaoEmpty, describeBaoDiagnosis, isBaoWhy } from "@/lib/baoConversation";
import { EMPTY_BAO_PLAN, type BaoPlan, quoteBaoPlan, plainSpeech, baoBuildOptions } from "@/lib/baoPlan";
import { BaoPlanCard, BaoCompareCards, BaoCollection } from "@/components/layout/DFLAssistPlan";
import { useBaoDistrictRates } from "@/hooks/useBaoDistrictRates";
import { normalizeDistrict, matchDeliveryRate } from "@/lib/addressIntelligence";
import { availableAddonsForProduct } from "@/lib/catalog";
import styles from "@/components/layout/DFLAssist.module.css";
import { Turn, currency, BaoProgress } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoCards } from "@/components/layout/bao-chat/useBaoCards";

function BaoGroupComplete({ next, onDrinks, onSide, onPersonalize }: { next: ReturnType<typeof baoGroupNext>; onDrinks: () => void; onSide: (product: Product) => void; onPersonalize: (product: Product) => void }) {
  const [sides, setSides] = useState(false);
  const options = [next.drinks && "bebidas", next.sides.length > 0 && "porções", next.personalize && "personalizar os lanches"].filter(Boolean) as string[];
  if (!options.length) return null;
  const said = options.length > 1 ? `${options.slice(0, -1).join(", ")} ou ${options[options.length - 1]}` : options[0];
  const lead = next.drinks || next.sides.length ? `Podemos incluir ${said}.` : "Podemos personalizar os lanches.";
  return <section className={styles.groupNext} data-bao-group-next>
    <h4>Quer deixar o pedido mais completo?</h4>
    <p>{next.drinkIncluded ? "A bebida já vem no combo. " : ""}{lead} Você também pode economizar e ficar com essa combinação.</p>
    <div className={styles.chips}>
      {next.drinks && <button type="button" className={styles.chip} onClick={onDrinks}>Ver bebidas</button>}
      {next.sides.length > 0 && <button type="button" className={styles.chip} aria-expanded={sides} onClick={() => setSides((open) => !open)}>Incluir porções</button>}
      {next.personalize && <button type="button" className={styles.chip} onClick={() => onPersonalize(next.personalize as Product)}>Personalizar lanches</button>}
    </div>
    {sides && <div className={styles.chips} role="group" aria-label="Porções que cabem no orçamento">{next.sides.map((side) => <button type="button" className={styles.chip} key={side.id} onClick={() => onSide(side)}>{side.name} · {currency(side.price)}</button>)}</div>}
  </section>;
}

export function useBaoPlanCards(m: ReturnType<typeof useBaoCards>) {
  const { listed, addons, products, loading, error, source, knowledge, openProduct, profile, turns, setTurns, setDraft, showAll, setShowAll, welcome, inputRef, catalogReady, productLookup, computeResults, queued, setQueued, addonsFor, addTurn, runSuggestion, suggestionRow, productCard, framed, opener, onFindProduct, onOpenCart, onClose } = m;
  const setPlanQuantity = (turnId: number, index: number, quantity: number) => setTurns((current) => current.map((turn) => turn.id !== turnId || !turn.plan ? turn
    : { ...turn, plan: { ...turn.plan, lines: turn.plan.lines.map((line, at) => at === index ? { ...line, quantity } : line) } }));
  const setPlan = (turnId: number, change: Partial<BaoPlan>) => setTurns((current) => current.map((turn) => turn.id !== turnId || !turn.plan ? turn : { ...turn, plan: { ...turn.plan, ...change } }));
  /** O que saiu do cardápio é dito pelo nome; a troca só acontece se o cliente tocar. */
  useEffect(() => {
    if (!queued || !turns.length) return;
    setQueued("");
    addTurn(queued);
  }, [queued, turns.length]);
  const unavailableNotice = (turnId: Turn["id"], plan: BaoPlan, quote: ReturnType<typeof quoteBaoPlan>) => {
    if (!quote.missing) return null;
    // O cadastro inteiro dá nome (e motivo) ao que saiu; a troca continua sendo escolha do cliente.
    const gone = plan.lines.map((line, index) => ({ line, index, product: productLookup.get(line.productId) ?? listed.find((item) => item.id === line.productId) })).filter((item) => !item.product || item.product.disponivel === false);
    const first = gone[0];
    const swaps = first?.product ? products.filter((product) => product.disponivel !== false && product.category === first.product!.category && !product.bundleItems?.length && !plan.lines.some((line) => line.productId === product.id))
      .sort((a, b) => Math.abs(a.price - first.product!.price) - Math.abs(b.price - first.product!.price)).slice(0, 2) : [];
    return <div className={styles.say} role="status" data-bao-unavailable>
      <p className={styles.why}><strong>{gone.flatMap((item) => item.product?.name ?? []).join(", ") || "Um item"}</strong> {gone.length > 1 ? "ficaram indisponíveis e saíram" : "ficou indisponível e saiu"} da conta{first?.product && pausedReason(first.product) ? `, ${pausedReason(first.product)}` : ""}.</p>
      {swaps.length > 0 && <div className={styles.chips}>{swaps.map((product) => <button type="button" className={styles.chip} key={product.id}
        onClick={() => setPlan(turnId, { lines: plan.lines.map((line, index) => index === first.index ? { productId: product.id, quantity: line.quantity, without: [] } : line) })}>Trocar por {product.name} · {currency(product.price)}</button>)}</div>}
    </div>;
  };
  const renderPlan = (turn: Turn, isLast: boolean) => {
    const plan = turn.plan!;
    const ask = turn.ambiguous && <div className={styles.say} role="status">
      <p className={styles.lead}>{framed(turn.ambiguous.unknown || turn.ambiguous.unavailableSize ? null : "clarify",
        turn.ambiguous.unavailableSize
          ? `Não tenho “${turn.ambiguous.said}” nessa apresentação (${turn.ambiguous.unavailableSize}). Tenho estas opções:`
          : turn.ambiguous.unknown
          ? `Não achei “${turn.ambiguous.said}” no cardápio. Qual destes você quer?`
          : turn.ambiguous.said ? `Qual “${turn.ambiguous.said}” você quer?` : "Qual deles?", turn.id)}</p>
      {isLast && <div className={styles.chips}>{turn.ambiguous.options.map((optionId) => productLookup.get(optionId)).filter((product): product is Product => Boolean(product))
        .map((product) => <button type="button" className={styles.chip} key={product.id} onClick={() => addTurn(plan.pending?.length ? product.name : `${plan.lines.length ? "mais " : ""}${turn.ambiguous!.quantity} ${product.name}${turn.ambiguous!.note ? ` ${turn.ambiguous!.note}` : ""}`)}>{product.name} · {currency(product.price)}</button>)}</div>}
    </div>;
    const unitAsk = plan.pendingUnit && isLast && <div className={styles.say} role="status">
      <p className={styles.lead}>{`Em qual lanche você quer ${plan.pendingUnit.action === "remove" ? "tirar" : "colocar"} ${plan.pendingUnit.terms.join(" e ")}: no primeiro, no segundo ou nos dois?`}</p>
      <div className={styles.chips}>
        <button type="button" className={styles.chip} onClick={() => addTurn("No primeiro")}>No primeiro</button>
        <button type="button" className={styles.chip} onClick={() => addTurn("No segundo")}>No segundo</button>
        <button type="button" className={styles.chip} onClick={() => addTurn("Nos dois")}>Nos dois</button>
      </div>
    </div>;
    if (ask && !plan.lines.length) return ask;
    const missed = !plan.pendingUnit && turn.unhandled?.length ? <p className={styles.why} role="status">Ainda não fiz: {turn.unhandled.map((part) => `“${part}”`).join(", ")}. Toque em Personalizar no item ou me diga de outro jeito.</p> : null;
    const quote = quoteBaoPlan(plan, products, addonsFor);
    if (turn.drinkAsk && isLast && catalogReady && plan.budget !== null) {
      const base = turn.drinkBase ?? plan;
      const picked = turn.choice && turn.choice !== "none" && plan.lines.length > base.lines.length ? plan.lines[plan.lines.length - 1].productId : undefined;
      return <BaoResponseView response={composeBaoDrinks(base, products, addonsFor, turn.choice, picked)} lookup={(productId) => productLookup.get(productId)}
      media={(productId) => { const product = productLookup.get(productId); return product?.image ? <CatalogThumb product={product} alt="" sizes="48px" /> : undefined; }}
      onChoose={(option) => setTurns((current) => current.map((item) => item.id === turn.id ? { ...item, plan: option.plan, choice: option.key } : item))}
      onAction={() => runSuggestion({ key: "review", label: "Revisar simulação", plan })} />;
    }
    if (!catalogReady) return <p className={styles.why}>Aguardando o cardápio para refazer a conta.</p>;
    if (!quote.rows.length) return <p className={styles.why}>Os itens dessa conta não estão disponíveis agora.</p>;
    // Falas antigas ficam como resumo: a conta que vale é sempre a mais recente.
    if (!isLast) return <p className={styles.why}>{quote.rows.map((row) => `${row.quantity}× ${row.product.name}`).join(", ")} · {currency(quote.subtotal)}</p>;
    const mode = plan.mode === "pickup" ? "Retirada, sem taxa de entrega." : plan.mode === "delivery" ? "A taxa de entrega depende do bairro e entra ao finalizar." : quote.rows.some((row) => row.addons.length || row.extra.length) ? "Antes de taxa de entrega e descontos." : "Antes de taxa de entrega, adicionais e descontos.";
    if (plan.budget !== null && turn.planIntent !== "per_person") {
      const units = quote.units, left = quote.underBudget, previous = turn.previousTotal ?? null;
      // Um item personalizado: a resposta fala dele, não de "1 item".
      const custom = quote.rows.length === 1 && units === 1 && (quote.rows[0].addons.length || quote.rows[0].without.length) ? quote.rows[0] : null;
      // Grupo: a resposta fala de pessoas atendidas e do que ainda cabe, sem empurrar o resto do orçamento.
      const group = !custom && quote.overBudget === null && (plan.people ?? 0) > 1 ? baoGroupNext(quote.rows, products, plan.people as number, left ?? 0) : null;
      const added = custom ? custom.addons.reduce((sum, addon) => sum + Math.round(addon.price * 100), 0) / 100 : 0;
      const title = custom ? (added ? `Seu ${custom.product.name} fica ainda mais completo.` : `Seu ${custom.product.name} fica assim.`)
        : quote.overBudget !== null ? `Passa ${currency(quote.overBudget)} do seu orçamento.`
        : turn.planIntent === "correction" && previous !== null && previous !== quote.subtotal ? `O total ${quote.subtotal < previous ? "cai" : "sobe"} de ${currency(previous)} para ${currency(quote.subtotal)}.`
        : group?.coverage && left ? `Encontrei uma boa opção para as ${plan.people} pessoas.`
        : (plan.people ?? 0) > 1 ? "Montei uma combinação para vocês."
        : left ? `${units === 1 ? "Cabe" : "Dá para pedir tudo"} dentro do seu orçamento.` : "Fecha certinho no seu orçamento.";
      return <>
        <BaoAnswer title={title} lead={custom ? `${added ? `O adicional custa ${currency(added)}` : "Sem custo a mais"} e ${quote.overBudget !== null ? `passa ${currency(quote.overBudget)} do orçamento` : "continua dentro do orçamento"}.` : group?.coverage && left && turn.planIntent !== "correction" ? "Sem precisar gastar todo o orçamento." : left ? <>{units === 1 ? "1 item" : `${units} itens`} e <strong>{currency(left)} disponíveis</strong> para complementar.</> : quote.overBudget !== null ? "Dá para ajustar os itens ou o orçamento." : "Usa o orçamento inteiro."} />
        {turn.resumed?.changes.map((change) => <p className={styles.why} key={change} data-bao-change>{change}</p>)}
        {(() => {
          const offer = turn.resumed?.offerId ? productLookup.get(turn.resumed.offerId) : undefined;
          return offer && offer.disponivel !== false ? <BaoSection title="Hoje tem um combo que sai mais em conta" icon={Tag}>
            <BaoBox><BaoProduct variant="row" media={offer.image ? <CatalogThumb product={offer} alt={offer.name} sizes="52px" /> : undefined} title={offer.name} notes={<small>{baoContents(offer, productLookup)}</small>} price={currency(offer.price)} />
              <p className={styles.why}>Os mesmos itens avulsos dão {currency(turn.resumed!.regular!)}: você economiza {currency(turn.resumed!.saving!)}.</p>
              <BaoPrimary onClick={() => openProduct(offer)}>Escolher o combo</BaoPrimary></BaoBox>
            <p className={styles.why}>Sua escolha anterior continua abaixo.</p>
          </BaoSection> : null;
        })()}
        {missed}
        {unavailableNotice(turn.id, plan, quote)}
        <BaoPlanCard quote={quote} note={mode} partial={Boolean(turn.ambiguous)} onOpen={openProduct} coverage={group ? group.coverage : undefined}
          proceed={group && !turn.ambiguous && onOpenCart ? onOpenCart : undefined}
          complete={group && left ? <BaoGroupComplete next={group} onDrinks={() => addTurn("E se acrescentar uma bebida?")} onPersonalize={openProduct}
            onSide={(side) => runSuggestion({ key: "side", label: `Acrescentar ${side.name}`, plan: { ...plan, lines: [...plan.lines, { productId: side.id, quantity: 1, without: [] }] } })} /> : undefined}
          budget={plan.budget} previous={previous} people={plan.people} delivery={plan.mode === "delivery"}
          onBudget={(value) => setPlan(turn.id, { budget: value })} onQuantity={quote.missing ? undefined : (index, quantity) => setPlanQuantity(turn.id, index, quantity)} />
        {unitAsk}
        {ask}
        {(!group || quote.rows.some((row) => isCatalogDrink(row.product))) && suggestionRow(plan)}
      </>;
    }
    return <>
      <div className={styles.say} role="status">
        <p className={styles.lead}>{framed("price", turn.planIntent === "per_person"
          ? quote.perPerson !== null ? `Dá ${currency(quote.perPerson)} por pessoa, para ${plan.people}.` : "Para dividir, me diga quantas pessoas são."
          : turn.planIntent === "correction" && !plan.pendingUnit ? `Ajustei: ${currency(quote.subtotal)}.` : turn.planIntent === "correction" && plan.pendingUnit ? "Antes de mexer, preciso confirmar:" : turn.planIntent === "selection" ? "Este é o que separamos:" : turn.ambiguous ? `Até agora, ${currency(quote.subtotal)}. Falta escolher ${turn.ambiguous.said ? `qual “${turn.ambiguous.said}”` : "um item"}.` : `Fica ${currency(quote.subtotal)}.`, turn.id)}</p>
        {quote.overBudget !== null && <p className={styles.why}>Passa {currency(quote.overBudget)} do limite de {currency(plan.budget!)}.</p>}
        {quote.underBudget !== null && <p className={styles.why}>Dentro do limite de {currency(plan.budget!)}{quote.underBudget > 0 ? `, sobram ${currency(quote.underBudget)}` : ""}.</p>}
        {turn.planIntent !== "per_person" && quote.perPerson !== null && <p className={styles.why}>{currency(quote.perPerson)} por pessoa, para {plan.people}.</p>}
      </div>
      {missed}
      {unavailableNotice(turn.id, plan, quote)}
      {quote.underBudget !== null && plan.budget !== null && <BaoLeftover label="Ainda disponível" value={currency(quote.underBudget)} used={plan.budget > 0 ? quote.subtotal / plan.budget : 0} />}
      <BaoPlanCard quote={quote} note={mode} partial={Boolean(turn.ambiguous)} onOpen={openProduct} onQuantity={quote.missing ? undefined : (index, quantity) => setPlanQuantity(turn.id, index, quantity)} />
      {unitAsk}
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
  const renderFee = (text: string, isLast: boolean) => {
    if (districtRates.loading) return <p className={styles.why}>Conferindo a tabela de bairros…</p>;
    const said = ` ${normalizeDistrict(text)} `;
    const spoken = districtRates.rates.filter((rate) => said.includes(` ${normalizeDistrict(rate.nome)} `)).sort((a, b) => b.nome.length - a.nome.length)[0];
    const home = profile?.addresses?.find((item) => item.isDefault) ?? profile?.addresses?.[0];
    // Nome incompleto ("Centro"): mostra os bairros da tabela que contêm o que foi dito, sem escolher por conta própria.
    const word = /\b(?:pro|pra|para o|para a|para|no|na|do|da|ao)\s+([a-z0-9]{4,}(?: [a-z0-9]+)?)\b/.exec(said)?.[1];
    const named = spoken?.nome ?? (word ? undefined : home?.district);
    const rate = named ? matchDeliveryRate(named, districtRates.rates) : undefined;
    const fee = Number(rate?.taxa);
    const close = !rate && word ? districtRates.rates.filter((item) => ` ${normalizeDistrict(item.nome)} `.includes(` ${word} `) && Number.isFinite(Number(item.taxa))).slice(0, 5) : [];
    if (close.length) return <div className={styles.say} role="status"><p className={styles.lead}>{framed("delivery", "Na tabela encontrei:", text.length)}</p>
      {close.map((item) => <p className={styles.why} key={item.nome}>{item.nome}: {Number(item.taxa) === 0 ? "sem taxa" : currency(Number(item.taxa))}</p>)}
      <p className={styles.why}>O checkout confere de novo com o seu endereço.</p></div>;
    const known = rate && Number.isFinite(fee) && fee >= 0 ? { district: rate.nome, fee, saved: !spoken } : null;
    return <BaoResponseView response={composeBaoFee(known, { failed: districtRates.failed, named: Boolean(word) })}
      onAction={isLast ? (action) => { if (action.key === "district") { setDraft("Quanto é a entrega no bairro "); inputRef.current?.focus(); } else addTurn(action.label); } : undefined} />;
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
  // Código citado agora ou o último conferido nesta visita; sem nenhum, o cupom público de boas-vindas.
  const renderCoupon = (said = "") => { const code = mentionedCouponCode(said) || rememberedCoupon(); return code ? <BaoCouponAnswer code={code} onOpenCart={onOpenCart} /> : <div className={styles.say} role="status">
    {welcome === undefined ? <div className={styles.skeletonLine} aria-label="Conferindo cupons" /> : welcome
      ? <>{opener("coupon")}<strong>Na primeira compra tem o {welcome.code}.</strong><p>{welcome.sentence}</p><p className={styles.why}>O campo “Cupom ou benefício” fica no segundo passo da finalização; o valor é conferido antes de confirmar.</p></>
      : <><strong>Não vi cupom público valendo agora.</strong><p>Se você recebeu um, digite em “Cupom ou benefício”, no segundo passo da finalização.</p></>}
    <div className={styles.chips}><button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button></div>
  </div>; };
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
      {builds.map(({ product, add, remove, total }) => <BaoProduct key={product.id} variant="row" media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="52px" /> : undefined} title={product.name}
        notes={<small>{[...add.map((item) => `com ${item.name.toLocaleLowerCase("pt-BR")} (+ ${currency(item.price)})`), ...remove.map((label) => `sem ${label.toLocaleLowerCase("pt-BR")}`)].join(" · ")}</small>}
        price={`${currency(total)}${group ? ` cada · ${currency(Math.round(total * 100) * group / 100)} para ${group}` : ""}`}
        action={{ label: <><SlidersHorizontal size={16} aria-hidden="true" />Montar</>, onClick: () => openProduct(product, { ...(remove.length ? { removed: remove } : {}), ...(add[0] ? { addonTerm: add[0].name } : {}) }), aria: `Personalizar ${product.name}` }} />)}
    </div>;
  };
  const renderAsk = (turn: Turn, offers: ReturnType<typeof computeResults>, isLast: boolean) => {
    const ctx = turn.ctx;
    const first = offers[0], rest = offers.slice(1, 6);
    // Falas antigas ficam como resumo: avisos de catálogo e alternativas valem só para a pergunta atual.
    if (!isLast && (!catalogReady || !first)) return <p className={styles.why}>Não mostrei opções para esse pedido.</p>;
    // A retirada liberada vai junto para o item; em combo, como observação.
    const intentFor = (offer: (typeof offers)[number]): ProductIntent | undefined => !offer.remove?.length ? undefined
      : offer.product.bundleItems?.length ? { unitKeys: offer.unitKeys ?? [] } : { removed: offer.remove };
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
        <p className={styles.why}>Escolha o lanche e confira as retiradas na personalização.</p>
        {removable.map((product) => <BaoProduct key={product.id} variant="row" media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="52px" /> : undefined} title={product.name} price={currency(product.price)}
          action={{ label: <><SlidersHorizontal size={16} aria-hidden="true" />Personalizar</>, onClick: () => openProduct(product, { removed: (product.removableIngredients ?? []).filter(item => ctx.excluded.some(term => matchesBaoExclusion(item.label, term))).map(item => item.label) }), aria: `Personalizar ${product.name}` }} />)}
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
      <BaoAnswer title={baoHeadline(ctx, first, knowledge?.voice?.tone ?? "natural")} lead={baoLead(isLast && ctx.budget !== null && first.estimatedProductTotal <= ctx.budget && !ctx.perPerson ? { ...ctx, budget: null } : ctx, first)} />
      {isLast ? productCard(first.product, turn.voice, intentFor(first), { line: null, off: first.remove }) : <p className={styles.why}><strong>{first.product.name}</strong> · {currency(first.product.price)}</p>}
      {isLast && ctx.budget !== null && !ctx.perPerson && first.estimatedProductTotal <= ctx.budget && <BaoLeftover label="Ainda disponível, sem a entrega" value={currency(Math.round((ctx.budget - first.estimatedProductTotal) * 100) / 100)} used={ctx.budget > 0 ? first.estimatedProductTotal / ctx.budget : 0} />}
      {isLast && isBaoWhy(turn.text) && <section className={styles.reason} data-bao-why><h4>Por que escolhi esse?</h4><p>{baoReason(ctx, offers)}</p></section>}
      {isLast && !showAll && !listing && (() => {
        const other = baoAlternative(ctx, offers, productLookup);
        if (!other) return null;
        const { product } = other.offer, gap = Math.round((other.offer.estimatedProductTotal - first.estimatedProductTotal) * 100) / 100;
        const bothFit = ctx.budget !== null && other.offer.estimatedProductTotal <= ctx.budget;
        // Acima do limite a alternativa aparece à parte, com a diferença dita e sem passar por resposta.
        const richer = gap > 0 && !ctx.perPerson && baoHighlights(product).some((item) => !baoHighlights(first.product).includes(item));
        const title = ctx.budget !== null && !bothFit ? `Acima do limite, por ${currency(gap)} a mais` : richer ? "Um pouco mais por mais sabor" : "Outra opção";
        return <div data-bao-other><BaoSection title={title}>
          <BaoProduct variant="alternative" media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="52px" /> : undefined} title={product.name} notes={<small>{richer ? <>{`Para quem gosta de ${baoHighlights(product).filter((item) => !baoHighlights(first.product).includes(item)).slice(0, 2).join(" e ")}.`}<br />{`+ ${currency(gap)} em relação ao ${first.product.name}`}</> : other.note}</small>} price={currency(product.price)}
            openLabel={`Ver também ${product.name}`} onOpen={() => openProduct(product, intentFor(other.offer))} />
          {bothFit && <p className={styles.why}>As duas opções cabem no seu orçamento.</p>}
        </BaoSection></div>;
      })()}
      {isLast && ctx.excluded.length > 0 && !ctx.drinksOnly && <p className={styles.safety}>Retirar ou não listar um ingrediente NÃO garante ausência no preparo. Se for alergia, confirme com a equipe.</p>}
      {isLast && rest.length > 1 && !showAll && !listing && <button type="button" className={styles.more} aria-expanded="false" onClick={() => setShowAll(true)}>Ver outras opções</button>}
      {isLast && (showAll || listing) && <BaoCollection products={offers.slice(1, 12).map((offer) => offer.product)} onOpen={(product) => { const offer = offers.find((item) => item.product.id === product.id); openProduct(product, offer && intentFor(offer)); }} onAsk={ctx.drinksOnly || ctx.terms.length || ctx.excluded.length || ctx.comboOnly || ctx.sort === "cheapest" ? undefined : (question) => addTurn(question)} />}
      {isLast && !ctx.drinksOnly && ctx.excluded.length > 0 && renderBuilds(ctx, offers.filter((offer) => offer.remove?.length).map((offer) => offer.product.id))}
      {isLast && !ctx.drinksOnly && (() => {
        if (first.product.bundleItems?.length || isCatalogDrink(first.product)) return null;
        const other = !showAll && !listing ? baoAlternative(ctx, offers, productLookup)?.offer.product : undefined;
        return suggestionRow({ ...EMPTY_BAO_PLAN, budget: ctx.budget, people: null, lines: [{ productId: first.product.id, quantity: 1, without: (first.remove ?? []).map((label) => label.toLocaleLowerCase("pt-BR")) }] }, other);
      })()}
    </>;
  };

  return { ...m, renderPlan, renderPrice, renderFee, renderCompare, renderCoupon, renderDelivery, renderAsk };
}
