import { haptic } from "@/lib/haptics";

/** G07: aponta o campo que falta (contorno, tremor discreto e toque), sem apagar o que foi digitado. */
export function flagField(field: HTMLElement | null | undefined) {
  if (!field) return;
  field.setAttribute("aria-invalid", "true");
  field.addEventListener("input", () => field.removeAttribute("aria-invalid"), { once: true });
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "center", behavior: "smooth" });
  if (!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    field.animate?.([0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
  }
  haptic("error");
}

/** Para formulários que trocam de etapa antes de o campo existir na tela. */
export function flagFieldSoon(selector: string) {
  window.setTimeout(() => flagField(document.querySelector<HTMLElement>(selector)), 80);
}
