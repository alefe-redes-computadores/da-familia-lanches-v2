"use client";

/** Campo de mensagem e opções da conversa. */
import { BaoChoices } from "@/components/ui/bao/BaoKit";
import { Wallet, Users, SlidersHorizontal, ShoppingBag, RotateCcw, MessageCircle, BookOpen, History, MoreHorizontal, ArrowUp } from "lucide-react";
import { setBaoKeepsHistory } from "@/store/baoSession";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { quoteBaoPlan } from "@/lib/baoPlan";
import styles from "@/components/layout/DFLAssist.module.css";
import { currency } from "@/components/layout/bao-chat/baoChatShared";
import type { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";

export function BaoComposer({ model }: { model: ReturnType<typeof useBaoPlanCards> }) {
  const { products, turns, draft, setDraft, helpOpen, setHelpOpen, inputRef, catalogReady, currentPlan, resetSimulation, addonsFor, addTurn, keepHistory, setKeepHistory, restart, onTour } = model;
  return <div className={styles.composerWrap}>
      {helpOpen && <div className={styles.helpMenu} id="bao-help-menu">
        {(() => {
          const ctx = turns[turns.length - 1]?.ctx, plan = currentPlan?.lines.length ? currentPlan : null;
          const quote = plan && catalogReady ? quoteBaoPlan(plan, products, addonsFor) : null;
          const budget = plan?.budget ?? ctx?.budget ?? null, people = plan?.people ?? ctx?.people ?? null;
          const type = (text: string) => { setHelpOpen(false); setDraft(text); inputRef.current?.focus(); };
          const tastes = [...(ctx?.terms ?? []).map((term) => `com ${term}`), ...(ctx?.excluded ?? []).map((term) => `sem ${term}`)].join(", ");
          return <BaoChoices bare question="Sua conversa" choices={[
            { key: "budget", title: budget === null ? "Definir orçamento" : "Alterar orçamento", hint: budget === null ? "Quanto você quer gastar" : `Agora ${currency(budget)}`, icon: Wallet, onClick: () => type("até R$ ") },
            { key: "people", title: "Quantidade de pessoas", hint: people ? `Agora ${people === 1 ? "1 pessoa" : `${people} pessoas`}` : "Para quantos é o pedido", icon: Users, onClick: () => type("para ") },
            { key: "tastes", title: "Preferências desta compra", hint: tastes || "Ingredientes e restrições", icon: SlidersHorizontal, onClick: () => type("sem ") },
            ...(quote?.rows.length ? [{ key: "view", title: "Ver minha simulação", hint: `${quote.units === 1 ? "1 item" : `${quote.units} itens`} · ${currency(quote.subtotal)}`, icon: ShoppingBag, onClick: () => { setHelpOpen(false); addTurn("Como ficou meu pedido?"); } }] : []),
            ...(plan ? [{ key: "reset", title: "Reiniciar simulação", hint: "Sem apagar sua sacola", icon: RotateCcw, onClick: resetSimulation }] : []),
            ...(turns.length ? [{ key: "new", title: "Nova conversa", hint: "Começar sem o contexto anterior", icon: MessageCircle, onClick: () => { setHelpOpen(false); restart(); } }] : []),
          ]} />;
        })()}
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
    </div>;
}
