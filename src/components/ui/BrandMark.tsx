import { COMMAND_SIGNATURE } from "./commandName";
/** Letras oficiais da identidade R06 (geometria do master, sem redesenho), na cor do texto e com a barra da marca. */
export function BrandMark({ className, variant = "familia" }: { className?: string; variant?: "familia" | "command" }) {
  return <svg className={className} viewBox="17 32 89 42" role="img" aria-label={variant === "command" ? "DFL COMMAND" : "DFL"} focusable="false">
    <path fill="currentColor" fillRule="evenodd" d="M17 32 H36 L48 44 V55 L38 65 H17 Z M26 41 V56 H34 L39 51 V47 L33 41 Z" />
    <path fill="currentColor" d="M54 32 H80 V40 H63 V46 H76 V54 H63 V65 H54 Z M86 32 H95 V56 H106 V65 H86 Z" />
    <rect x="44" y="70" width="35" height="4" rx="2" fill={variant === "command" ? COMMAND_SIGNATURE : "#FFCC24"} />
  </svg>;
}
