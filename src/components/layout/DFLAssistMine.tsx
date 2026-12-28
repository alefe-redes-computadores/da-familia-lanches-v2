"use client";

import { useEffect, useState } from "react";
import { ChevronRight, UtensilsCrossed } from "lucide-react";
import type { Product } from "@/data/products";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { useAuthStore } from "@/store/auth.store";
import { useUIStore } from "@/store/ui";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { useLoyaltyRule } from "@/hooks/useLoyaltyRule";
import { useShopStatus } from "@/hooks/useShopStatus";
import { readSavedProductIds } from "@/lib/savedProductIds";
import { composeBaoDate } from "@/lib/baoResponse";
import { BaoProduct } from "@/components/ui/bao/BaoProduct";
import { BaoResponseView } from "@/components/ui/bao/BaoResponseView";
import { weeklyHoursSentence } from "@/lib/channelReplies";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import type { StoreSettings } from "@/lib/storeSchedule";
import { baoDateAnswer, baoRewardAnswer, specialDate, type BaoMine } from "@/lib/baoMine";
import styles from "./DFLAssist.module.css";

type Props = { kind: BaoMine; text: string; products: readonly Product[]; catalogReady: boolean; onOpen: (product: Product) => void };
const currency = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Só é montado quando o cliente pergunta: as leituras da conta não acontecem antes disso. */
export function DFLAssistMine(props: Props) {
  if (props.kind === "addresses") return <Addresses />;
  if (props.kind === "reward") return <Reward />;
  if (props.kind === "date") return <SpecialDate text={props.text} />;
  return <Items {...props} />;
}

function Say({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return <div className={styles.say} role="status"><p>{text}</p>
    {action && onAction && <div className={styles.chips}><button type="button" className={styles.chip} onClick={onAction}>{action}</button></div>}</div>;
}

function Addresses() {
  const user = useAuthStore((state) => state.currentUser);
  const openModal = useUIStore((state) => state.openModal);
  const { profile, loading, confirmed } = useUserProfile(user);
  if (!user) return <Say text="Entre na sua conta para ver os endereços salvos." action="Abrir minha conta" onAction={() => openModal("account")} />;
  if (loading) return <Say text="Conferindo seus endereços…" />;
  if (!confirmed) return <Say text="Não consegui conferir seus endereços agora." action="Abrir minha conta" onAction={() => openModal("account")} />;
  const list = profile?.addresses ?? [];
  if (!list.length) return <Say text="Você ainda não salvou endereço. Dá para salvar na sua conta." action="Abrir minha conta" onAction={() => openModal("account")} />;
  // Nome e bairro bastam para reconhecer; o endereço completo fica na conta.
  return <Say text={`Salvo na sua conta: ${list.map((item) => `${item.label || "Endereço"}${item.district ? ` (${item.district})` : ""}${item.isDefault ? ", o principal" : ""}`).join("; ")}.`} action="Ver na minha conta" onAction={() => openModal("account")} />;
}

function Reward() {
  const user = useAuthStore((state) => state.currentUser);
  const openModal = useUIStore((state) => state.openModal);
  const rule = useLoyaltyRule();
  const stats = useCustomerOrderStats();
  if (user && stats.loading) return <Say text="Conferindo seus pedidos…" />;
  const text = baoRewardAnswer({ signedIn: Boolean(user), active: rule ? rule.active : null, everyOrders: rule?.everyOrders ?? 0, completed: stats.initialized && !stats.error ? stats.completed : null });
  return <Say text={text} action={rule?.active ? "Ver fidelidade" : undefined} onAction={() => openModal("rewards")} />;
}

function SpecialDate({ text }: { text: string }) {
  const shop = useShopStatus();
  const asked = specialDate(text, new Date(), shop.publicSchedule?.timezone);
  if (!asked) return <Say text="Me diga o dia que você quer conferir." />;
  const facts = shop.publicSchedule ? { confirmed: shop.publicFactsConfirmed === true, ...shop.publicSchedule } : null;
  // Leitura feita e nada publicado não é falha de leitura: diz o que aconteceu, sem presumir o horário da semana.
  if (!shop.publicSchedule || (!facts?.confirmed && shop.confirmed !== true)) return <Say text={baoDateAnswer(asked, facts)} />;
  // Sem os fatos públicos conferidos, nem a exceção nem o horário da semana são afirmados.
  const found = facts?.confirmed ? shop.publicSchedule.exceptions.find((item) => item.date === asked.date) : undefined;
  return <BaoResponseView response={composeBaoDate(asked, found, facts?.confirmed ? weeklyHoursSentence({ schedule: shop.publicSchedule.schedule } as StoreSettings) : "", `${businessWhatsAppUrl().split("?")[0]}?text=${encodeURIComponent(`Olá! Vocês abrem ${asked.name}?`)}`)} />;
}

function Items({ kind, products, catalogReady, onOpen }: Props) {
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => { setSaved(readSavedProductIds()); }, []);
  if (!catalogReady) return <Say text="Ainda estou conferindo o cardápio." />;
  const favorites = kind === "favorites";
  const found = favorites ? saved.flatMap((id) => products.filter((product) => product.id === id)) : products.filter((product) => product.disponivel === false);
  if (!found.length) return <Say text={favorites ? "Não há favoritos salvos neste aparelho. Toque no coração na página de um item para guardar." : "Nada do cardápio está marcado como em falta agora."} />;
  return <div className={styles.others}>
    <p className={styles.why}>{favorites ? "Salvos neste aparelho:" : "Em falta agora:"}</p>
    {found.slice(0, 8).map((product) => <BaoProduct key={product.id} variant="row" media={product.image ? <CatalogThumb product={product} alt={product.name} sizes="52px" /> : undefined} title={product.name} price={currency(product.price)}
      notes={favorites && product.disponivel === false ? <small>Indisponível agora</small> : null}
      action={favorites && product.disponivel !== false ? { label: "Ver", onClick: () => onOpen(product), aria: `Abrir ${product.name}` } : undefined} />)}
  </div>;
}
