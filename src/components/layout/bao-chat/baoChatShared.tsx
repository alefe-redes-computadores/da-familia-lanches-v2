/** Tipos, atalhos e peças puras da conversa do Bão. */
import { BaoMeter } from "@/components/ui/bao/BaoKit";
import { Users, Wallet, SlidersHorizontal, PackageCheck } from "lucide-react";
import type { ProductIntent } from "@/store/ui";
import { type BaoOrderQuestion } from "@/lib/baoOrderStatus";
import type { Product } from "@/data/products";
import { type DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { type BaoFeedbackKind } from "@/lib/baoFeedback";
import { type BaoContext, type BaoEconomy, type BaoIngredientAnswer } from "@/lib/baoConversation";
import { type BaoMine } from "@/lib/baoMine";
import { type BaoPlan, type BaoPlanIntent, type BaoAsk } from "@/lib/baoPlan";
import styles from "@/components/layout/DFLAssist.module.css";

export type Props = {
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
export type Turn = {
  id: number; text: string; ctx: BaoContext; previousTotal?: number;
  /** Retomada de outro dia: o que mudou e a oferta mais vantajosa de hoje. */
  drinkAsk?: boolean;
  drinkBase?: BaoPlan;
  choice?: string;
  /** Produtos da comparação por critério. */
  ids?: string[];
  resumed?: { changes: string[]; offerId?: string; regular?: number; saving?: number };
  /** O que o Bão entendeu, quando difere do que foi digitado (abreviação ou "esse/ele"). */
  query?: string;
  /** Atalhos oferecidos junto da resposta (esclarecimento ou próximo passo). */
  next?: string[];
  kind: "ask" | "help" | "channels" | "greeting" | "delivery" | "ingredient" | "order" | "bag" | "total" | "compare" | "coupon" | "plan" | "price" | "fee" | "feedback" | "mode" | "mine" | "worth" | "discover";
  mode?: "pickup" | "delivery";
  help?: DFLHelpAnswer; econ?: BaoEconomy; ingredient?: BaoIngredientAnswer; order?: BaoOrderQuestion; voice: string; note?: string; pair?: [string, string]; feedback?: BaoFeedbackKind; mine?: BaoMine;
  /** Pedido combinado na conversa até esta fala (vale para as próximas). */
  plan?: BaoPlan; planIntent?: BaoPlanIntent; ambiguous?: BaoAsk;
  unhandled?: string[];
  price?: { productId: string; extra: string[]; options?: string[] };
};
/** Problema com pedido já feito não vira conta de itens. */
export const PLAN_STEPS_ASIDE = new Set(["cancel", "reschedule", "complaint", "charge_issue", "delivery_issue", "change_order", "pix_done", "catering", "no_messages", "half_portion"]);
export const NO_TURNS: Turn[] = [];
export const NO_EXPANDED: Set<number> = new Set();
export const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// VF56: intenções de compra da tela inicial. Cada uma vira pergunta normal da conversa (mesmo motor, mesmas fontes).
export const BAO_INTENTS = [
  { label: "Pedir em família", hint: "Combos para compartilhar", ask: "Combos", tone: "identity", Icon: Users },
  { label: "Economizar", hint: "Ver as boas ofertas", ask: "Promoções", tone: "economy", Icon: Wallet },
  { label: "Do meu jeito", hint: "Escolher ingredientes", ask: "", tone: "identity", Icon: SlidersHorizontal },
  { label: "Meu pedido", hint: "Acompanhar a entrega", ask: "Cadê meu pedido?", tone: "logistics", Icon: PackageCheck },
] as const;
export function BaoProgress({ econ }: { econ: BaoEconomy }) {
  return <div className={styles.progress}>
    <BaoMeter tone="goal" percent={econ.percent} label={`${econ.percent}% da meta estimada de entrega grátis`} />
    <div className={styles.progressLabels}><span>{currency(econ.subtotal)}</span><span>{currency(econ.threshold)}</span></div>
  </div>;
}
