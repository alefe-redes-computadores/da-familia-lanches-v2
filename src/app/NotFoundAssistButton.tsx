"use client";
import { Sparkles } from "lucide-react";

/** Abre o Bão (mesmo evento usado pelo restante do Site). */
export function NotFoundAssistButton({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event("dfl:assist-open"))}><Sparkles size={18} aria-hidden="true" /> Me ajuda a encontrar</button>;
}
