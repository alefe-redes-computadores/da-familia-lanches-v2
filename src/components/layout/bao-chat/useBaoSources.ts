"use client";

/** Fontes oficiais (cardápio, loja, pagamento, fidelidade, conhecimento) e memória da conversa. */
import { useMemo, useState, useEffect, useRef } from "react";
import { useShopStatus } from "@/hooks/useShopStatus";
import { useAuthStore } from "@/store/auth.store";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useBaoMemoryStore, useBaoMemory } from "@/store/baoSession";
import type { ProductIntent } from "@/store/ui";
import { useCustomerOrders } from "@/hooks/useCustomerOrders";
import { useCatalog } from "@/hooks/useCatalog";
import { useCartStore } from "@/store/cart.store";
import type { Product } from "@/data/products";
import { type DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { type CommercialSettings, getCommercialSettings } from "@/lib/commercialSettings";
import { useLoyaltyRule } from "@/hooks/useLoyaltyRule";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { useBaoKnowledge } from "@/hooks/useBaoKnowledge";
import { findAnswer } from "@/lib/baoKnowledge";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { loadFirestore } from "@/lib/firestoreClient";
import { WELCOME_COUPON_CODE, currentWelcomeCoupon, welcomeCouponSentence } from "@/lib/welcomeCoupon";
import { EMPTY_BAO_CONTEXT } from "@/lib/baoConversation";
import { useVisualCampaign } from "@/components/layout/visualCampaignContext";
import { Turn, NO_TURNS, NO_EXPANDED, type Props } from "@/components/layout/bao-chat/baoChatShared";

export function useBaoSources(props: Props) {
  const { onFindProduct, onOpenProduct, onOpenCart, onOpenOrders, onTour, onClose, ask, onAsked } = props;
  const campaign = useVisualCampaign();
  // Somente produtos confirmados pelo servidor: o catálogo local de reserva nunca é recomendado como se fosse atual.
  const { addons, confirmedProducts: products, products: listed, loading, error, source, relationIndex } = useCatalog({ sellable: true, withRelations: true });
  const shopStatus = useShopStatus();
  const paymentFacts = usePaymentFacts();
  const loyaltyRule = useLoyaltyRule();
  const knowledge = useBaoKnowledge();
  // Resposta escrita pelo administrador: relida a cada desenho, então desligar vale também na conversa retomada.
  const taughtAnswer = (text: string): DFLHelpAnswer | null => {
    const found = findAnswer(text, knowledge);
    return found ? { topic: "human", title: "Sobre isso", guidance: found.answer, action: "human", actionLabel: "Falar com a equipe", taught: true } : null;
  };
  const cartItems = useCartStore((state) => state.items);
  const cartTotal = useCartStore((state) => state.getCartTotal());
  // Ao abrir um item, guardo como estava a sacola: na volta, o Bão confirma o que foi adicionado (sem repetir se nada mudou).
  const openProduct = (product: Product, intent?: ProductIntent) => {
    useBaoMemoryStore.getState().set("bagMark", Object.fromEntries(useCartStore.getState().items.map((item) => [item.cartId, item.quantity || 0])));
    onOpenProduct(product, intent);
  };
  const cartUnits = useMemo(() => cartItems.reduce((total, item) => total + (item.quantity || 0), 0), [cartItems]);
  const [commercial, setCommercial] = useState<CommercialSettings | null>(null);
  const user = useAuthStore((state) => state.currentUser);
  const { profile } = useUserProfile(user);
  const authLoading = useAuthStore((state) => state.loading);
  // Pedidos da conta só são consultados depois que o cliente pergunta por eles (sem leitura desnecessária ao abrir o Bão).
  const storeProfile = useStoreProfile();
  const officialChannels = useOfficialChannels();
  const [ordersAsked, setOrdersAsked] = useBaoMemory<boolean>("ordersAsked", false);
  const customerOrders = useCustomerOrders(ordersAsked ? user : null);
  const [turns, setTurns] = useBaoMemory<Turn[]>("turns", NO_TURNS);
  // Texto digitado e posição de leitura fazem parte da conversa: voltam ao reabrir.
  const [draft, setDraft] = useBaoMemory<string>("draft", "");
  const [showAll, setShowAll] = useBaoMemory<boolean>("showAll", false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [expandedAnswers, setExpandedAnswers] = useBaoMemory<Set<number>>("expanded", NO_EXPANDED);
  useEffect(() => {
    const mark = useBaoMemoryStore.getState().values.bagMark as Record<string, number> | undefined;
    if (!mark) return;
    useBaoMemoryStore.getState().set("bagMark", undefined);
    const added = useCartStore.getState().items.map((item) => ({ name: item.name, units: (item.quantity || 0) - (mark[item.cartId] ?? 0) })).filter((entry) => entry.units > 0);
    if (!added.length) return;
    const names = added.map((entry) => `${entry.units > 1 ? `${entry.units}× ` : ""}${entry.name}`);
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0];
    setTurns((current) => {
      const priorPlan = [...current].reverse().find((item) => item.plan)?.plan;
      return [...current, { id: (current[current.length - 1]?.id ?? 0) + 1, text: "", ctx: (current[current.length - 1]?.ctx ?? EMPTY_BAO_CONTEXT), kind: "bag", voice: "", ...(priorPlan ? { plan: priorPlan } : {}), note: `Adicionei à sua sacola: ${list}.` }];
    });
  // Só na volta para a conversa.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Cupom público de boas-vindas: consultado só quando o cliente pergunta; sem cupom válido, nada é prometido.
  const askedCoupon = turns.some((turn) => turn.kind === "coupon");
  const [welcome, setWelcome] = useState<{ code: string; sentence: string } | null | undefined>(undefined);
  useEffect(() => {
    if (!askedCoupon) return;
    let alive = true;
    void loadFirestore().then(async ({ fs: { doc, getDoc }, db }) => {
      const snap = await getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE));
      const rules = currentWelcomeCoupon(snap.exists() ? snap.data() : null);
      if (alive) setWelcome(rules ? { code: rules.code, sentence: welcomeCouponSentence(rules) } : null);
    }).catch(() => { if (alive) setWelcome(null); });
    return () => { alive = false; };
  }, [askedCoupon]);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  useEffect(() => { let alive = true; void getCommercialSettings().then((value) => { if (alive) setCommercial(value); }).catch(() => {}); return () => { alive = false; }; }, []);

  return { onFindProduct, onOpenProduct, onOpenCart, onOpenOrders, onTour, onClose, ask, onAsked, campaign, addons, products, listed, loading, error, source, relationIndex, shopStatus, paymentFacts, loyaltyRule, knowledge, taughtAnswer, cartItems, cartTotal, openProduct, cartUnits, commercial, user, profile, authLoading, storeProfile, officialChannels, setOrdersAsked, customerOrders, turns, setTurns, draft, setDraft, showAll, setShowAll, helpOpen, setHelpOpen, expandedAnswers, setExpandedAnswers, welcome, inputRef, bodyRef, lastRef };
}
