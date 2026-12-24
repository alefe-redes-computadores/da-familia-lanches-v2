"use client";

import type { BaoCategory } from "@/lib/baoKnowledge";
import { BaoOpportunity } from "./BaoOpportunity";
import { useBaoInsights } from "./useBaoInsights";

/** A descoberta aparece na tela onde se resolve; sem contribuição a fazer, silêncio. */
export function BaoContextNote({ categories, onOpen }: { categories: readonly BaoCategory[]; onOpen: () => void }) {
  const { items } = useBaoInsights();
  // Composição e retiradas do cardápio já são ditas pelo painel de ingredientes, na mesma tela: aqui só o que ele não diz.
  const open = items.filter((item) => item.term && item.status === "pendente" && categories.includes(item.category));
  if (!open.length) return null;
  return <BaoOpportunity tag="Bão · Oportunidade" headline={open.length === 1 ? "Clientes procuraram algo que falta aqui" : `${open.length} assuntos que os clientes procuraram`} text={`${open.slice(0, 3).map((item) => `“${item.term}” (${item.count})`).join(", ")}.`} action={{ label: "Ver e resolver", onClick: onOpen }} />;
}
