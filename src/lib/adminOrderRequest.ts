/** Envio de uma etapa do pedido pelo Admin. As rotas de aceite e de etapa são idempotentes, por isso uma resposta
    perdida, demorada ou com acesso vencido é repetida uma vez; persistindo a dúvida, quem decide é o registro no servidor. */
export type AdminActionReply = { ok?: boolean; changed?: boolean; status?: string; rewardAwarded?: boolean; error?: string; gaps?: string[]; current?: string };

/** Nenhuma espera do Admin fica aberta: vencido o prazo, a etapa não segue adiante e a tela é liberada. */
export function within<T>(task: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => fail(new Error(message)), ms);
    task.then((value) => { clearTimeout(timer); done(value); }, (error) => { clearTimeout(timer); fail(error); });
  });
}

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
  tokenTimeoutMs?: number;
  send?: typeof fetch;
}): Promise<{ httpOk: boolean; data: AdminActionReply | null; retried: boolean }> {
  const send = input.send ?? fetch;
  let force = false;
  let last: { httpOk: boolean; data: AdminActionReply | null } | null = null;
  // Tempo de cada fase no console do aparelho, para medir onde a espera acontece.
  const times: Record<string, number> = {};
  const timed = async <T,>(phase: string, task: Promise<T>) => { const at = Date.now(); try { return await task; } finally { times[phase] = (times[phase] ?? 0) + Date.now() - at; } };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const token: string = await timed("acesso", within(input.token(force), input.tokenTimeoutMs ?? 8000, "SESSION_TIMEOUT"));
      const response: Response = await timed("envio", send(input.path, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: input.body,
        signal: AbortSignal.timeout(input.timeoutMs),
        cache: "no-store",
      }));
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
  const saved = await timed("conferencia", within(input.confirm(), input.confirmTimeoutMs ?? 6000, "CONFIRM_TIMEOUT").catch(() => null));
  console.info("[admin/etapa] sem resposta direta", times);
  if (saved === input.expected) return { httpOk: true, data: { ok: true, changed: true, status: saved }, retried: true };
  if (!last) throw new Error("Sem resposta do servidor e a etapa não consta gravada. Confira a internet e toque de novo.");
  return { ...last, retried: true };
}
