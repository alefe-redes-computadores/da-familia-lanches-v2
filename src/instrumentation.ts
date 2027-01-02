import { installHmlEgressGuard } from "@/lib/hmlEgress";

/** Roda uma vez quando o servidor sobe. Em produção não altera nada. */
export function register() {
  installHmlEgressGuard(process.env as Record<string, string | undefined>);
}
