"use client";

/** Simulação guardada, retomada e sugestões de próximo passo. */
import { type BaoSimulationSnapshot, restoreBaoSimulation, serializeBaoSimulation, type BaoRevalidation, revalidateBaoSimulation } from "@/lib/baoSimulation";
import { useState, useEffect } from "react";
import { readBaoSimulationRaw, writeBaoSimulationRaw } from "@/store/baoSession";
import type { Product } from "@/data/products";
import { EMPTY_BAO_CONTEXT } from "@/lib/baoConversation";
import { EMPTY_BAO_PLAN, needsProductChoice } from "@/lib/baoPlan";
import { availableAddonsForProduct } from "@/lib/catalog";
import type { useBaoAnswers } from "@/components/layout/bao-chat/useBaoAnswers";

export function useBaoContinuity(m: ReturnType<typeof useBaoAnswers>) {
  const { listed, addons, products, user, authLoading, turns, setTurns, setHelpOpen, catalogReady } = m;
  // Simulação de outro dia: lida uma vez por abertura; a gravação acompanha a conversa atual.
  const owner = user?.uid ?? "guest";
  const [saved, setSaved] = useState<BaoSimulationSnapshot | null>(null);
  const [openedAt] = useState(() => Date.now());
  useEffect(() => { if (!authLoading) setSaved(restoreBaoSimulation(readBaoSimulationRaw(), owner, Date.now())); }, [owner, authLoading]);
  const currentPlan = [...turns].reverse().find((item) => item.plan)?.plan;
  useEffect(() => {
    if (!catalogReady || authLoading || !currentPlan) return;
    const raw = serializeBaoSimulation(currentPlan, products, owner, Date.now(), addonsFor);
    if (raw) writeBaoSimulationRaw(raw);
  }, [currentPlan, products, catalogReady, owner, authLoading]);
  const [queued, setQueued] = useState("");
  const forgetSimulation = () => { writeBaoSimulationRaw(null); setSaved(null); };
  const resume = (ask?: string) => {
    if (!saved) return;
    const back: BaoRevalidation = revalidateBaoSimulation(saved, listed, addonsFor);
    setTurns([{ id: 1, text: "Continuar minha simulação", ctx: { ...EMPTY_BAO_CONTEXT, people: saved.people, budget: saved.budget }, voice: "", kind: "plan", plan: back.plan, planIntent: "selection",
      resumed: { changes: back.changes, offerId: back.offer?.product.id, regular: back.offer?.regular, saving: back.offer?.saving } }]);
    setSaved(null);
    // O pedido seguinte ("bebida", "entrega") entra na conversa já retomada.
    if (ask) setQueued(ask);
  };
  const resetSimulation = () => {
    forgetSimulation(); setHelpOpen(false);
    setTurns((current) => [...current, { id: (current[current.length - 1]?.id ?? 0) + 1, text: "Reiniciar simulação", ctx: EMPTY_BAO_CONTEXT, voice: "", kind: "greeting", plan: EMPTY_BAO_PLAN, note: "Zerei a simulação. Sua sacola continua como estava.", next: ["Ver lanches", "Combos", "Promoções"] }]);
  };
  const addonsFor = (product: Product) => availableAddonsForProduct(product, addons ?? []);
  const needsNoChoice = (product: Product) => product.disponivel !== false && !needsProductChoice(product);

  return { ...m, saved, setSaved, openedAt, currentPlan, queued, setQueued, forgetSimulation, resume, resetSimulation, addonsFor, needsNoChoice };
}
