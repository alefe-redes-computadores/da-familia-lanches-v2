"use client";

import { BaoNote } from "@/components/ui/BaoNote";
import type { BaoCategory } from "@/lib/baoKnowledge";
import { useBaoInsights } from "./useBaoInsights";

/** A descoberta aparece na tela onde se resolve, só quando há pergunta de cliente; sem isso, silêncio. */
export function BaoContextNote({ categories, onOpen }: { categories: readonly BaoCategory[]; onOpen: () => void }) {
  const { items } = useBaoInsights();
  const open = items.filter((item) => item.term && item.status === "pendente" && categories.includes(item.category));
  if (!open.length) return null;
  const top = open.slice(0, 3).map((item) => `“${item.term}” (${item.count})`).join(", ");
  return <BaoNote headline={open.length === 1 ? "Clientes procuraram algo que falta aqui" : `${open.length} assuntos que os clientes procuraram`} action={{ label: "Ver e resolver", onClick: onOpen }}><p>{top}.</p></BaoNote>;
}
