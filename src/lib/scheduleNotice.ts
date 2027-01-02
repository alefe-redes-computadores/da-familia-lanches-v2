/** O motivo de não ter dado certo, em linguagem de cliente. Nada foi mudado em nenhum destes casos. */
export function scheduleFailureNotice(error: unknown, action: "cancel" | "reschedule"): string {
  const code = String((error as { message?: unknown } | null)?.message ?? "");
  const kept = "Seu agendamento foi preservado.";
  if (code.includes("FULL")) return "Esse horário acabou de lotar. Escolha outro.";
  if (code.includes("SLOT_DISABLED")) return "A loja não aceita mais esse horário. Escolha outro.";
  if (code.includes("NOT_CANCELLABLE") || code.includes("NOT_RESCHEDULABLE")) return "Esse pedido já saiu do agendamento. Fale com a loja para mudar.";
  if (code.includes("NOT_FOUND")) return `Não encontramos este pedido nesta conta. ${kept}`;
  if (code.includes("AUTH") || code.includes("UNAUTHORIZED")) return `Sua entrada expirou. Entre de novo e repita. ${kept}`;
  return `${action === "cancel" ? "Não foi possível cancelar agora." : "Não foi possível reagendar agora."} Confira a conexão e tente de novo. ${kept}`;
}
