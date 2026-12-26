"use client";
import { createContext, useContext } from "react";
import type { VisualCampaign } from "@/lib/visualCampaigns";

/** Só o contexto: quem lê a campanha vigente não precisa carregar o provedor (rede, rota, relógio). */
export const VisualCampaignContext = createContext<VisualCampaign | null>(null);
export function useVisualCampaign() { return useContext(VisualCampaignContext); }
