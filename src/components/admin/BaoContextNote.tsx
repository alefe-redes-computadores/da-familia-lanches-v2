"use client";

import type { BaoCategory } from "@/lib/baoKnowledge";
import { BaoOpportunity } from "./BaoOpportunity";
import { useBaoInsights } from "./useBaoInsights";

/** A descoberta aparece na tela onde se resolve; sem contribuição a fazer, silêncio. */
export function BaoContextNote({ categories, onOpen }: { categories: readonly BaoCategory[]; onOpen: () => void }) {
  const { items, catalog } = useBaoInsights();
  const open = items.filter((item) => item.term && item.status === "pendente" && categories.includes(item.category));
  const incomplete = categories.includes("cardapio") && catalog ? Math.max(catalog.missingIngredients, catalog.toConfirm) : 0;
  if (incomplete) return <BaoOpportunity tag="Bão · Oportunidade" headline="Complete a composição dos lanches" text="Alguns produtos ainda não têm composição confirmada. Com ela, o Bão responde sobre ingredientes e recomenda com mais segurança." action={{ label: `Revisar ${incomplete === 1 ? "1 produto" : `${incomplete} produtos`}`, onClick: onOpen }} />;
  if (!open.length) return null;
  return <BaoOpportunity tag="Bão · Oportunidade" headline={open.length === 1 ? "Clientes procuraram algo que falta aqui" : `${open.length} assuntos que os clientes procuraram`} text={`${open.slice(0, 3).map((item) => `“${item.term}” (${item.count})`).join(", ")}.`} action={{ label: "Ver e resolver", onClick: onOpen }} />;
}
