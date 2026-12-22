"use client";

import { BookOpen, ClipboardList, MessageCircle, ShoppingCart } from "lucide-react";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { getDFLHelpAnswer, type DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { channelById, channelSentence, channelState, visibleChannels } from "@/lib/officialChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import styles from "./DFLAssistHelpDesk.module.css";

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Pergunta sobre canais oficiais (WhatsApp, Instagram, plataformas): responde só com o que o gestor configurou. */
export const asksOfficialChannels = (text: string) => /\b(canal|canais|whats|zap|instagram|insta|ifood|keeta|99|aplicativo|app de entrega|onde pe[cç]o|como pe[cç]o)/i.test(plain(text));

/** Resposta de ajuda do Bão dentro da conversa: uma só caixa, orientação objetiva e uma ação. Nunca cria pedido nem envia dados. */
export function DFLAssistHelpDesk({ query, answer: given, voice = "", onTour, onOpenCart, onOpenOrders }: {
  query: string;
  answer?: DFLHelpAnswer | null;
  /** Frase da Bão Voice escolhida quando a fala foi criada (nunca a cada renderização). */
  voice?: string;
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
  const whatsappBase = (whatsapp?.url || businessWhatsAppUrl()).split("?")[0];
  if (!answer && !channelLines.length) return null;

  return (
    <section className={styles.reply} aria-label="Orientação do Bão" role="status">
      {channelLines.length > 0 ? <>
        <strong>{voice ? `${voice}: canais oficiais` : "Canais oficiais"}</strong>
        {channelLines.map(line => <p key={line}>{line}</p>)}
      </> : answer && <>
        <strong>{answer.title}</strong>
        <p>{answer.guidance}</p>
        {answer.caution && <small className={styles.caution}>{answer.caution}</small>}
        {answer.action === "orders" && <button type="button" onClick={onOpenOrders}><ClipboardList size={16} aria-hidden="true" />{answer.actionLabel}</button>}
        {answer.action === "cart" && <button type="button" onClick={onOpenCart}><ShoppingCart size={16} aria-hidden="true" />{answer.actionLabel}</button>}
        {answer.action === "tour" && <div className={styles.row}><button type="button" onClick={onTour}><BookOpen size={16} aria-hidden="true" />{answer.actionLabel}</button><button type="button" onClick={onOpenOrders}><ClipboardList size={16} aria-hidden="true" />Conferir Meus Pedidos</button></div>}
        {answer.action === "human" && whatsappState === "unavailable" && <small>{whatsapp?.note || "O WhatsApp está indisponível por enquanto."}</small>}
        {answer.action === "human" && whatsappState === "enabled" && <a href={`${whatsappBase}?text=${encodeURIComponent("Olá! Preciso de ajuda para realizar um pedido no site da Da Família Lanches.")}`} rel="noopener noreferrer" target="_blank" data-brand="whatsapp" data-brand-chip="true"><MessageCircle size={16} />{answer.actionLabel}</a>}
        {answer.action === "catalog" && <small>Me diga pessoas, orçamento ou ingrediente que eu separo opções do cardápio.</small>}
      </>}
    </section>
  );
}
