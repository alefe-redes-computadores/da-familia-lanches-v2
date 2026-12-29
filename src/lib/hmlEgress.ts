/**
 * Saída do servidor na homologação: só o que está aqui. Vale para todo `fetch`, inclusive integrações que venham
 * a ser configuradas por engano. Em produção não é instalada.
 */
const ANY_METHOD = [
  /^(localhost|127(\.\d+){3}|\[?::1\]?)$/,
  /(^|\.)(invalid|internal)$/,
  /(^|\.)googleapis\.com$/,
  /^dfl-(site|entregas)-tracking-[a-z0-9-]+\.vercel\.app$/,
  // Cache de dados da própria plataforma: o endereço chega por cabeçalho, não por variável. Sem ele a
  // homologação nunca guarda nem invalida o cardápio, e a consistência passa aqui sem valer para a produção.
  /^[a-z0-9]+\.suspense-cache\.vercel-infra\.com$/,
];
/** Leitura pública (imagens, listas de arquivos e endereços). Nunca envio. */
const READ_ONLY = [/^raw\.githubusercontent\.com$/, /^api\.github\.com$/, /^media\.dafamilialanches\.com\.br$/, /^api\.geoapify\.com$/];

export function hmlAllowsRequest(rawUrl: string, method: string, internalHosts: ReadonlySet<string> = new Set()): boolean {
  let url: URL;
  try { url = new URL(rawUrl); } catch { return false; }
  if (url.protocol === "data:" || url.protocol === "blob:") return true;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || internalHosts.has(host) || ANY_METHOD.some((p) => p.test(host))) return true;
  return /^(GET|HEAD)$/i.test(method) && READ_ONLY.some((p) => p.test(host));
}

export function installHmlEgressGuard(env: Record<string, string | undefined>, target: { fetch: typeof fetch } = globalThis): boolean {
  if (env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION !== "1") return false;
  // Serviços internos da própria plataforma (cache) chegam por variável de ambiente.
  const internal = new Set<string>();
  for (const value of [env.SUSPENSE_CACHE_URL, env.RUNTIME_CACHE_ENDPOINT, env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
    if (!value) continue;
    try { internal.add(new URL(value.includes("://") ? value : `https://${value}`).hostname.toLowerCase()); } catch { /* valor sem endereço */ }
  }
  const nativeFetch = target.fetch;
  target.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const request = typeof input === "object" && input !== null && "url" in input ? input as Request : null;
    const url = request ? request.url : String(input);
    if (!hmlAllowsRequest(url, init?.method || request?.method || "GET", internal)) {
      let host = "endereço inválido";
      try { host = new URL(url).hostname; } catch { /* mantém o texto */ }
      console.warn("[hml/isolamento] saída bloqueada", { host });
      throw new Error(`HML_EGRESS_BLOCKED:${host}`);
    }
    return nativeFetch.call(target, input, init);
  }) as typeof fetch;
  return true;
}
