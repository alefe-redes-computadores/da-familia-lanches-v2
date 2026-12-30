/** Envio de uma etapa do pedido pelo Admin. As rotas de aceite e de etapa são idempotentes, por isso uma resposta
    perdida, demorada ou com acesso vencido é repetida uma vez; persistindo a dúvida, quem decide é o registro no servidor. */
export type AdminActionReply = { ok?: boolean; changed?: boolean; status?: string; rewardAwarded?: boolean; error?: string; gaps?: string[]; current?: string };

export async function sendAdminAction(input: {
  path: string;
  body: string;
  timeoutMs: number;
  /** Token da sessão; `force` renova antes de repetir depois de um 401. */
  token: (force: boolean) => Promise<string>;
  /** Lê a etapa gravada direto no servidor (nunca o cache do aparelho). */
  confirm: () => Promise<string | null>;
  expected: string;
  confirmTimeoutMs?: number;
  send?: typeof fetch;
}): Promise<{ httpOk: boolean; data: AdminActionReply | null; retried: boolean }> {
  const send = input.send ?? fetch;
  let force = false;
  let last: { httpOk: boolean; data: AdminActionReply | null } | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const token = await input.token(force);
      const response = await send(input.path, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: input.body,
        signal: AbortSignal.timeout(input.timeoutMs),
        cache: "no-store",
      });
      const data = await response.json().catch(() => null) as AdminActionReply | null;
      last = { httpOk: response.ok, data };
      // Resposta do próprio Site com decisão (aceita ou recusa fundamentada): não se repete.
      const retry = response.status === 401 || response.status >= 500 || data === null;
      if (!retry) return { ...last, retried: attempt > 0 };
      force = response.status === 401;
    } catch {
      last = null;
    }
  }
  // A conferência também tem prazo: leitura presa não pode segurar a tela indefinidamente.
  const saved = await Promise.race([input.confirm().catch(() => null), new Promise<null>((done) => setTimeout(done, input.confirmTimeoutMs ?? 6000, null))]);
  if (saved === input.expected) return { httpOk: true, data: { ok: true, changed: true, status: saved }, retried: true };
  if (!last) throw new Error("Sem resposta do servidor e a etapa não consta gravada. Confira a internet e toque de novo.");
  return { ...last, retried: true };
}
