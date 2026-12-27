"use client";

import { Activity, Bell, BookOpen, CalendarClock, ChevronRight, Gift, Images, Megaphone, MessageCircle, Settings, Store, Ticket, TrendingUp, Truck, XCircle, Sparkles, Share2, FlaskConical } from "lucide-react";
import type { ComponentType } from "react";
import { haptic } from "@/lib/haptics";
import styles from "./ManagementDirectory.module.css";

type Item = [key: string, label: string, Icon: ComponentType<{ size?: number; "aria-hidden"?: boolean | "true" | "false" }>, badge: number | null, hint: string];

export function ManagementDirectory({ storeState, canceledCount, attentionCount, onStore, onSelect }: {
  storeState: { tone: string; label: string; detail: string };
  canceledCount: number | null;
  attentionCount: number;
  onStore: () => void;
  onSelect: (key: string) => void;
}) {
  const groups: Array<[string, Item[]]> = [
    ["Comercial", [
      ["catalogo", "Cardápio", BookOpen, null, "Produtos e adicionais"],
      ["campanhas", "Campanhas", Megaphone, null, "Banners e datas"],
      ["cupons", "Cupons", Ticket, null, "Descontos e ofertas"],
      ["fidelidade", "Fidelidade", Gift, null, "Recompensas"],
    ]],
    ["Operação", [
      ["operacao", "Loja e horários", Store, null, "Agenda e abertura"],
      ["frete", "Entregas", Truck, null, "Taxas e frete"],
      ["mensageria", "Mensageria", MessageCircle, null, "Clientes"],
      ["canais", "Canais oficiais", Share2, null, "Links da loja"],
      ["relatorios", "Relatórios", TrendingUp, null, "Vendas e produtos"],
      ["agendamentos", "Agendamentos", CalendarClock, null, "Pedidos futuros"],
      ["cancelados", "Cancelados", XCircle, canceledCount, "Histórico"],
    ]],
    ["Recursos e suporte", [
      ["bao", "Bão Gestor", Sparkles, null, "O que falta saber"],
      ["midia", "Central de mídia", Images, null, "Imagens"],
      ["gestao", "Saúde da operação", Activity, null, "Diagnóstico"],
      ["notificacoes", "Notificações", Bell, attentionCount, "Avisos"],
      ["preferencias", "Preferências", Settings, null, "Aparência do painel"],
      // Só no build de homologação e só dentro do painel autenticado: nenhum atalho aparece para o cliente.
      ...(process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === "1" ? [["homologacao", "Centro de homologação", FlaskConical, null, "Cenários e contas de teste"] as Item] : []),
    ]],
  ];
  return (
    <section id="admin-management" className={styles.directory} aria-label="Gestão da loja">
      <header className={styles.head}><h2>Gestão</h2><p>Administre sua operação</p></header>
      <button type="button" className={styles.store} data-tone={storeState.tone} onClick={() => { haptic("step"); onStore(); }} aria-label={`Loja ${storeState.label}. ${storeState.detail}. Abrir controle rápido da loja`}>
        <i aria-hidden="true" />
        <span><strong>Loja {storeState.label.toLowerCase()}</strong><small>{storeState.detail}</small></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      {groups.map(([group, items]) => (
        <div key={group} className={styles.group} role="group" aria-label={group}>
          <h3>{group}</h3>
          <ul>
            {items.map(([key, label, Icon, badge, hint]) => (
              <li key={`${key}-${label}`}>
                <button type="button" title={hint} onClick={() => { haptic("step"); onSelect(key); }}>
                  <span className={styles.icon}><Icon size={22} aria-hidden="true" />{badge != null && badge > 0 && <b>{badge > 99 ? "99+" : badge}</b>}</span>
                  <span className={styles.text}><strong>{label}</strong><small>{hint}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
