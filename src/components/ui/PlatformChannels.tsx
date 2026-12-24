"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, ShieldCheck, ShoppingBag, Store } from "lucide-react";
import { ModalBase } from "@/components/ui/ModalBase";
import { sendCampaignEvent } from "@/lib/commercialLinks";
import { channelCode } from "@/lib/channelRoutes";
import type { PlatformGroup, PlatformStore } from "@/lib/officialChannels";
import styles from "./PlatformChannels.module.css";

const BRAND: Record<string, string> = { ifood: "iFood", "99food": "99", keeta: "keeta" };
const DATA_BRAND: Record<string, string> = { ifood: "ifood", "99food": "food99", keeta: "keeta" };
const preposition = (key: string) => key === "keeta" ? "na" : "no";

const Mark = ({ group }: { group: PlatformGroup }) => <span className={styles.mark} data-platform={DATA_BRAND[group.key] ?? "other"} aria-hidden="true">{BRAND[group.key] ?? <ShoppingBag size={24} />}</span>;
const open = (store: PlatformStore) => ({ href: store.channel.url as string, target: "_blank", rel: "noopener noreferrer", onClick: () => sendCampaignEvent(channelCode(store.channel.id), "view") });

/** Cada plataforma aparece uma vez. Uma loja ativa abre direto; várias, o seletor; nenhuma, fica indisponível. */
export function PlatformChannels({ groups, tone = "dark" }: { groups: PlatformGroup[]; tone?: "dark" | "light" }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const selected = groups.find((group) => group.key === chosen);
  if (!groups.length) return null;
  return <>
    <ul className={styles.grid} data-tone={tone}>{groups.map((group) => {
      const active = group.stores.filter((store) => !store.paused);
      const face = (detail: string, arrow = false) => <><Mark group={group} /><strong>{group.name}{arrow && <ChevronDown size={14} aria-hidden="true" />}</strong><small>{detail}</small></>;
      return <li key={group.key} data-platform-group={group.key}>
        {active.length === 0 ? <span className={styles.tile} aria-disabled="true">{face(group.stores[0].channel.note || "Indisponível agora")}</span>
          : active.length === 1 ? <a className={styles.tile} {...open(active[0])} aria-label={`Pedir ${preposition(group.key)} ${group.name}: ${active[0].name}`}>{face("Abrir loja")}</a>
          : <button type="button" className={styles.tile} aria-haspopup="dialog" onClick={() => setChosen(group.key)}>{face(`${active.length} lojas`, true)}</button>}
      </li>;
    })}</ul>
    {selected && <ModalBase title={`Peça pelo ${selected.name}`} tone="dark" surface="dark" onClose={() => setChosen(null)}>
      <div className={styles.sheet}>
        <div className={styles.head}><Mark group={selected} /><p>Escolha a loja que deseja acessar</p></div>
        <ul>{selected.stores.map((store) => <li key={store.channel.id}>
          {store.paused ? <span className={styles.store} aria-disabled="true"><i aria-hidden="true"><Store size={20} /></i><span><b>{store.name}</b><small>{store.channel.note || "Indisponível por enquanto"}</small></span></span>
            : <a className={styles.store} {...open(store)} aria-label={`Pedir ${preposition(selected.key)} ${selected.name}: ${store.name}`}><i aria-hidden="true"><Store size={20} /></i><span><b>{store.name}</b><small>Ver cardápio {preposition(selected.key)} {selected.name}</small></span><ExternalLink size={18} aria-hidden="true" /></a>}
        </li>)}</ul>
        <p className={styles.official}><ShieldCheck size={16} aria-hidden="true" />Canais oficiais da Da Família Lanches</p>
      </div>
    </ModalBase>}
  </>;
}
