/**
 * Normaliza relatorios de violacao de CSP (`report-uri`: application/csp-report; `report-to`:
 * application/reports+json). Guarda so o necessario para diagnostico e descarta query/fragmento das URLs,
 * que podem conter dados do cliente. Nada e persistido: o endpoint apenas registra no log do servidor.
 */
export type CspViolation = {
  directive: string;
  blocked: string;
  document: string;
  source: string;
  line: number | null;
  disposition: string;
};

const clip = (value: unknown, max = 160) => (typeof value === "string" ? value.slice(0, max) : "");

/** Mantem origem + caminho; devolve a palavra-chave (inline, eval, data...) quando nao for URL. */
export function stripUrl(value: unknown): string {
  const text = clip(value, 400);
  if (!text) return "";
  try {
    const url = new URL(text);
    return clip(`${url.origin}${url.pathname}`, 160);
  } catch {
    return clip(text, 40);
  }
}

function fromBody(body: Record<string, unknown>): CspViolation | null {
  const directive = clip(body["effectiveDirective"] ?? body["effective-directive"] ?? body["violated-directive"] ?? body["violatedDirective"], 60);
  if (!directive) return null;
  const line = Number(body["lineNumber"] ?? body["line-number"]);
  return {
    directive,
    blocked: stripUrl(body["blockedURL"] ?? body["blocked-uri"] ?? body["blockedUri"]),
    document: stripUrl(body["documentURL"] ?? body["document-uri"] ?? body["documentUri"]),
    source: stripUrl(body["sourceFile"] ?? body["source-file"]),
    line: Number.isFinite(line) && line > 0 ? Math.trunc(line) : null,
    disposition: clip(body["disposition"], 12) || "report",
  };
}

export function parseCspReports(raw: string): CspViolation[] {
  if (!raw || raw.length > 16_384) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  const entries: unknown[] = Array.isArray(data) ? data : [data];
  const out: CspViolation[] = [];
  for (const entry of entries.slice(0, 10)) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    // report-to: { type: "csp-violation", body: {...} } | report-uri: { "csp-report": {...} }
    const body = record["csp-report"] ?? (record["type"] === "csp-violation" ? record["body"] : null);
    if (!body || typeof body !== "object") continue;
    const violation = fromBody(body as Record<string, unknown>);
    if (violation) out.push(violation);
  }
  return out;
}
