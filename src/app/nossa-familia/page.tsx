import type { Metadata } from "next";
import { NossaFamilia } from "@/components/home/NossaFamilia";

export const metadata: Metadata = { title: "Nossa família", description: "Horário, atendimento e canais oficiais da Da Família Lanches.", alternates: { canonical: "/nossa-familia" } };

export default function NossaFamiliaPage() { return <NossaFamilia />; }
