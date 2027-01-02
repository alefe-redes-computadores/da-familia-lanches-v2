"use client";

import { Banknote, BookOpen, Camera, QrCode, ClipboardList, Copy, CreditCard, ExternalLink, MapPin, MessageCircle, ShoppingBag, Megaphone } from "lucide-react";
import { channelLinks, handoffText } from "@/lib/baoExperience";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { getDFLHelpAnswer, type DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { channelById, channelSentence, channelState, groupPlatforms, visibleChannels } from "@/lib/officialChannels";
import { PlatformChannels } from "@/components/ui/PlatformChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { currentWelcomeCoupon, welcomeCouponSentence, WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import styles from "./DFLAssistHelpDesk.module.css";

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Pergunta sobre canais oficiais (WhatsApp, Instagram, plataformas): responde só com o que o gestor configurou. */
export const asksOfficialChannels = (text: string) => /\b(canal|canais|whats|zap|instagram|insta|ifood|keeta|99|aplicativo|app de entrega|onde pe[cç]o|como pe[cç]o)/i.test(plain(text));

const asksCoupon = (text: string) => /\b(cupom|cupons|desconto|primeira compra|bemvindo10?)\b/i.test(plain(text));

/** Frase do cupom de primeira compra, lida do cadastro; vazia se não estiver valendo ou não der para ler. */
function useWelcomeCoupon(active: boolean) {
  const [sentence, setSentence] = useState("");
  useEffect(() => {
    if (!active) return;
    let alive = true;
    try {
      void getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE)).then((snap) => {
        const rules = currentWelcomeCoupon(snap.exists() ? snap.data() : null);
        if (alive && rules) setSentence(welcomeCouponSentence(rules));
      }).catch(() => undefined);
    } catch { /* sem Firestore: nao afirma cupom */ }
    return () => { alive = false; };
  }, [active]);
  return sentence;
}

/** Resposta de ajuda do Bão dentro da conversa: uma só caixa, orientação objetiva e uma ação. Nunca cria pedido nem envia dados. */
export function DFLAssistHelpDesk({ query, answer: given, voice = "", orderCode = null, onTour, onOpenCart, onOpenOrders }: {
  query: string;
  answer?: DFLHelpAnswer | null;
  /** Frase da Bão Voice escolhida quando a fala foi criada (nunca a cada renderização). */
  voice?: string;
  /** Pedido aberto do próprio cliente, quando há um só. */
  orderCode?: string | null;
  onTour: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
}) {
  const channels = useOfficialChannels();
  const answer = given ?? (query ? getDFLHelpAnswer(query) : null);
  // Canais oficiais: o Bão responde com o que o gestor configurou (nada de contato inventado; plataformas externas nunca "abertas agora").
  const channelLines = !given && asksOfficialChannels(query) ? visibleChannels(channels).filter(c => c.id !== "bao").map(channelSentence).filter(Boolean) : [];
  const whatsapp = channelById(channels, "whatsapp");
  const whatsappState = whatsapp ? channelState(whatsapp) : "enabled";
  const coupon = useWelcomeCoupon(asksCoupon(query));
  const whatsappBase = (whatsapp?.url || businessWhatsAppUrl()).split("?")[0];
  const [copied, setCopied] = useState(false);
  const copy = (value: string) => { void navigator.clipboard?.writeText(value).then(() => setCopied(true)).catch(() => setCopied(false)); };
  const message = (base: string) => `${whatsappBase}?text=${encodeURIComponent(handoffText(base, answer?.whatsappText ? query : "", orderCode))}`;
  if (!answer && !channelLines.length) return null;

  return (
    <section className={styles.reply} aria-label="Orientação do Bão" role="status">
      {channelLines.length > 0 ? <>
        <strong>{voice ? `${voice}: canais oficiais` : "Canais oficiais"}</strong>
        {channelLines.map(line => <p key={line}>{line}</p>)}
        <div className={styles.links}>{channelLinks(channels.filter((c) => c.kind !== "platform")).map(link => <a className={styles.action} key={link.href} href={link.href} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" />{link.label}</a>)}</div>
        <PlatformChannels groups={groupPlatforms(channels)} tone="light" />
      </> : answer && <>
        {!answer.quietTitle && <strong>{answer.title}</strong>}
        {answer.sections?.length ? answer.sections.map(part => <div className={styles.section} key={part.title}><strong>{part.title}</strong><p>{part.text}</p></div>) : <p className={styles.guidance}>{answer.guidance}</p>}
        {answer.methods?.length ? <ul className={styles.methods} aria-label="Formas aceitas">{answer.methods.map((method) => <li key={method}>{method === "pix" ? <QrCode size={20} aria-hidden="true" /> : method === "card" ? <CreditCard size={20} aria-hidden="true" /> : <Banknote size={20} aria-hidden="true" />}{method === "pix" ? "Pix" : method === "card" ? "Cartão" : "Dinheiro"}</li>)}</ul> : null}
        {answer.cards && <PlatformChannels groups={groupPlatforms(channels.filter((c) => answer.cards!.some((card) => card.kind === "platform" && card.href === c.url)))} tone="light" />}
        {answer.cards?.filter(card => card.kind !== "platform").map(card => <a className={styles.card} data-kind={card.kind} key={card.href} href={card.href} target="_blank" rel="noopener noreferrer">
          {card.kind === "instagram" || card.kind === "social" ? <Camera size={20} aria-hidden="true" /> : card.kind === "support" ? <MessageCircle size={20} aria-hidden="true" /> : card.kind === "communication" ? <Megaphone size={20} aria-hidden="true" /> : <ShoppingBag size={20} aria-hidden="true" />}
          <span><b>{card.label}</b><small>{card.hint}</small></span><ExternalLink size={16} aria-hidden="true" />
        </a>)}
        {(answer.links?.length || answer.copy) ? <div className={styles.links}>
          {answer.links?.map(link => <a className={styles.action} key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">{/mapa/i.test(link.label) ? <MapPin size={16} aria-hidden="true" /> : <ExternalLink size={16} aria-hidden="true" />}{link.label}</a>)}
          {answer.copy && <button type="button" className={styles.action} onClick={() => copy(answer.copy!.value)}><Copy size={16} aria-hidden="true" />{copied ? "Copiado" : answer.copy.label}</button>}
        </div> : null}
        {answer.box && <div className={styles.box}><span><CreditCard size={18} aria-hidden="true" />{answer.box.title}</span><p>{answer.box.text}</p></div>}
        {answer.after && <p>{answer.after}</p>}
        {coupon && <p>{coupon}</p>}
        {answer.caution && <small className={styles.caution}>{answer.caution}</small>}
        {answer.action === "orders" && <button type="button" className={styles.action} onClick={onOpenOrders}><ClipboardList size={16} aria-hidden="true" />{answer.actionLabel}</button>}
        {answer.action === "cart" && <button type="button" className={styles.action} onClick={onOpenCart}><ShoppingBag size={16} aria-hidden="true" />{answer.actionLabel}</button>}
        {answer.action === "tour" && <div className={styles.row}><button type="button" className={styles.action} onClick={onTour}><BookOpen size={16} aria-hidden="true" />{answer.actionLabel}</button><button type="button" className={styles.action} onClick={onOpenOrders}><ClipboardList size={16} aria-hidden="true" />Conferir Meus Pedidos</button></div>}
        {answer.action === "human" && whatsappState === "unavailable" && <small>{whatsapp?.note || "O WhatsApp está indisponível por enquanto."}</small>}
        {answer.action === "human" && whatsappState === "enabled" && <a href={message(answer.whatsappText ?? "Olá! Preciso de ajuda para realizar um pedido no site da Da Família Lanches.")} rel="noopener noreferrer" target="_blank" className={styles.primary}><MessageCircle size={16} />{answer.actionLabel}</a>}
        {answer.action === "orders" && answer.whatsappText && whatsappState === "enabled" && <a href={message(answer.whatsappText)} rel="noopener noreferrer" target="_blank" className={styles.primary}><MessageCircle size={16} aria-hidden="true" />Falar com a equipe</a>}
        {answer.also === "orders" && <button type="button" className={styles.quiet} onClick={onOpenOrders}><ClipboardList size={16} aria-hidden="true" />{answer.alsoLabel ?? "Abrir Meus Pedidos"}</button>}
        {(answer.action === "human" || (answer.action === "orders" && answer.whatsappText)) && whatsappState === "enabled" && <small>A conversa abre com a mensagem pronta; a equipe só recebe quando você enviar.</small>}
        {answer.action === "catalog" && <small>Me diga pessoas, orçamento ou ingrediente que eu separo opções do cardápio.</small>}
      </>}
    </section>
  );
}
