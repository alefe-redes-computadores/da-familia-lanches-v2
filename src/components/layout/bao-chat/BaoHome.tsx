"use client";

/** Começo da conversa: retomada, atalhos e um convite por vez. */
import { BaoProduct } from "@/components/ui/bao/BaoProduct";
import { BaoIconTile } from "@/components/ui/bao/BaoIcon";
import { BaoResume } from "@/components/ui/bao/BaoResume";
import { revalidateBaoSimulation, baoSimulationAge } from "@/lib/baoSimulation";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { campaignMessage } from "@/lib/campaignMessages";
import { quoteBaoPlan } from "@/lib/baoPlan";
import styles from "@/components/layout/DFLAssist.module.css";
import { BAO_INTENTS, currency, BaoProgress } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";

export function BaoHome({ model }: { model: ReturnType<typeof useBaoPlanCards> }) {
  const { listed, campaign, products, openProduct, turns, setDraft, inputRef, catalogReady, complements, economy, proactive, saved, openedAt, forgetSimulation, resume, addonsFor, addTurn } = model;
  return <>
      {turns.length === 0 && <>
        {/* Havendo o que retomar, a retomada é o único foco: sem saudação competindo. */}
        {saved && catalogReady ? (() => {
          const now = revalidateBaoSimulation(saved, listed, addonsFor), quote = quoteBaoPlan(now.plan, products, addonsFor);
          return <BaoResume age={baoSimulationAge(saved.savedAt, openedAt)} people={saved.people} budget={saved.budget} total={quote.subtotal} units={quote.units} changes={now.changes}
            before={saved.lines.reduce((sum, line) => sum + Math.round(line.unit * 100) * line.quantity, 0) / 100}
            onResume={() => resume()} onDrink={() => resume("acrescentar uma bebida")} onDelivery={() => resume("quanto fica a entrega?")} onPayment={() => resume("quais as formas de pagamento?")} onDiscard={forgetSimulation} />;
        })()
          : <div className={styles.hello}><strong>O que tá dando vontade hoje?</strong><p>Me conta o que você gosta. Eu te ajudo a montar o pedido.</p>{campaignMessage(campaign, "greeting") && <p className={styles.season}>{campaignMessage(campaign, "greeting")}</p>}</div>}
        {!(saved && catalogReady) && <div className={styles.intents} role="group" aria-label="Atalhos">
          {BAO_INTENTS.map(({ label, hint, ask: question, tone, Icon }) => <button type="button" className={styles.intent} key={label} onClick={() => { if (question) { addTurn(question); return; } setDraft("Quero com "); inputRef.current?.focus(); }}>
            <BaoIconTile icon={Icon} tone={tone} /><strong>{label}</strong><small>{hint}</small>
          </button>)}
        </div>}
        {proactive?.id === "bao-complement" && complements[0] && <div className={styles.say}><strong>Quer completar seu pedido?</strong><p>{complements[0].title}</p>
          <BaoProduct variant="row" media={complements[0].product.image ? <CatalogThumb product={complements[0].product} alt={complements[0].product.name} sizes="52px" /> : undefined} title={complements[0].product.name} price={currency(complements[0].product.price)}
            action={{ label: "Ver", onClick: () => openProduct(complements[0].product), aria: `Abrir detalhes de ${complements[0].product.name}` }} /></div>}
        {proactive?.id === "bao-delivery" && economy && <div className={styles.say}><strong>{economy.headline}</strong><p>{economy.summary}</p><BaoProgress econ={economy} /></div>}
      </>}
    </>;
}
