import { BrandOpening } from "@/components/ui/BrandOpening";

/** Só aparece enquanto a próxima tela realmente não chegou; a navegação já pronta não mostra nada. */
export default function Loading() {
  return <div style={{ minHeight: "60vh", display: "grid", placeItems: "center" }}><BrandOpening variant="command" label="Restaurando sua sessão segura…" immediate /></div>;
}
