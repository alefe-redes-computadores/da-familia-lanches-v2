/**
 * Autoridade semântica dos ícones do Bão (AX65–AX68, GOLD 64/65): o mesmo assunto tem sempre o mesmo
 * símbolo Lucide. Produto usa a foto real; sem foto, o símbolo da categoria. Espessura 1,75 vem do CSS da conversa;
 * tamanhos: auxiliar 16, habitual 20, destaque 22; superfície de apoio 44–48.
 */
import { Beef, Drumstick, EggFried, Flame, Ham, LeafyGreen, Banknote, Bike, Calculator, CalendarDays, CircleAlert, CircleCheck, CircleX, Clock, CreditCard, CupSoda, Ellipsis, Lightbulb, PackageX, Sparkles, TrendingDown, TriangleAlert, GitCompareArrows, Headphones, History, Info, Layers, MapPin, MessageCircle, PackageCheck, QrCode, ReceiptText, RefreshCw, ShoppingBag, SlidersHorizontal, Store, Tag, Undo2, UtensilsCrossed, Users, Wallet, X, ShieldAlert, Trash2, type LucideIcon } from "lucide-react";

export const BAO_ICON = {
  budget: Wallet, promotion: Tag, bag: ShoppingBag, simulation: Calculator, people: Users, compare: GitCompareArrows,
  delivery: Bike, pickup: Store, address: MapPin, hours: Clock, calendar: CalendarDays, support: Headphones, chat: MessageCircle, order: PackageCheck,
  pix: QrCode, card: CreditCard, cash: Banknote, summary: ReceiptText,
  resume: History, adjust: SlidersHorizontal, undo: Undo2, refresh: RefreshCw, info: Info, ok: CircleCheck, unavailable: CircleAlert,
  bao: Sparkles, suggestion: Lightbulb, saving: TrendingDown, soldOut: PackageX, attention: TriangleAlert, more: Ellipsis, error: CircleX, blocked: ShieldAlert, remove: Trash2,
  bacon: Flame, ham: Ham, chicken: Drumstick, meat: Beef, egg: EggFried, salad: LeafyGreen,
  drink: CupSoda, composition: Layers, product: UtensilsCrossed, none: X,
} as const satisfies Record<string, LucideIcon>;

export type BaoIconName = keyof typeof BAO_ICON;

/** Representação de produto sem fotografia. */
export const baoProductFallback = (category?: string): LucideIcon => category === "bebidas" ? BAO_ICON.drink : BAO_ICON.product;

/** Cor por assunto (GOLD 69). Lista aberta: símbolo novo entra aqui e toda tela herda. */
export type BaoTone = "identity" | "economy" | "logistics" | "payment" | "attention" | "danger" | "neutral";
const TONES: Record<Exclude<BaoTone, "neutral">, BaoIconName[]> = {
  identity: ["bao", "suggestion", "chat", "adjust", "people", "compare", "composition", "bacon", "ham", "chicken", "meat", "egg", "salad"],
  economy: ["budget", "promotion", "saving"],
  logistics: ["delivery", "pickup", "address", "order", "bag"],
  payment: ["pix", "card", "cash", "summary"],
  attention: ["attention", "soldOut", "unavailable", "info"],
  // Horário e atendimento normais são neutros: laranja só na exceção (tone="attention").
  danger: ["error", "blocked", "remove"],
};

/** Símbolo fora do registro fica neutro: cor só quando há significado declarado. */
export function baoTone(icon: LucideIcon): BaoTone {
  for (const [tone, names] of Object.entries(TONES)) if (names.some((name) => BAO_ICON[name] === icon)) return tone as BaoTone;
  return "neutral";
}

/** Ingrediente pelo nome (AX83, GOLD 98): símbolo próprio quando o Lucide representa; senão, composição. Lista aberta. */
export function baoIngredientIcon(label: string): BaoIconName {
  const text = label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return INGREDIENT.find(([pattern]) => pattern.test(text))?.[1] ?? "composition";
}
const INGREDIENT: [RegExp, BaoIconName][] = [[/bacon/, "bacon"], [/presunto|pernil|lombo/, "ham"], [/frango/, "chicken"], [/carne|costela|hamburguer|salsicha|calabresa/, "meat"], [/\bovo/, "egg"], [/salada|alface|tomate|rucula/, "salad"]];
