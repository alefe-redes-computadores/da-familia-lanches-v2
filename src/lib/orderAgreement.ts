/** Combinado com o cliente (contrato v1 com o Entregas): só fatos tipados, sem texto livre.
 *  É um PEDIDO do cliente, nunca um compromisso da loja. Retirada de ingrediente e pagamento
 *  já têm autoridade no pedido e não entram aqui. */
export const DROPOFF_PLACES = [
  { value: "porta", label: "Na porta", phrase: "entregar na porta" },
  { value: "portaria", label: "Portaria", phrase: "entregar na portaria" },
  { value: "recepcao", label: "Recepção", phrase: "entregar na recepção" },
  { value: "vizinho", label: "Com vizinho", phrase: "deixar com vizinho" },
] as const;
export type DropoffPlace = (typeof DROPOFF_PLACES)[number]["value"];
export type AgreementWindow = { from: string; to: string };
export type AgreementChoice = { dropoff?: DropoffPlace; window?: AgreementWindow };
export type OrderAgreement = {
  version: 1;
  expiresAt: string;
  facts: Array<{ type: "dropoff"; place: DropoffPlace } | ({ type: "window" } & AgreementWindow)>;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const VALID_HOURS = 12;
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
const place = (value: unknown) => DROPOFF_PLACES.find((item) => item.value === value)?.value;
const windowOf = (value: unknown): AgreementWindow | undefined => {
  const { from, to } = record(value);
  return typeof from === "string" && typeof to === "string" && TIME.test(from) && TIME.test(to) && from < to ? { from, to } : undefined;
};

/** Retirada não leva combinado; pedido agendado já tem horário e não leva janela. */
export function normalizeAgreementChoice(raw: unknown, context: { delivery: boolean; scheduled: boolean }): AgreementChoice | null {
  if (!context.delivery) return null;
  const dropoff = place(record(raw).dropoff);
  const window = context.scheduled ? undefined : windowOf(record(raw).window);
  return dropoff || window ? { ...(dropoff ? { dropoff } : {}), ...(window ? { window } : {}) } : null;
}

export function buildOrderAgreement(choice: AgreementChoice | null, clock: { occurredAt: string; scheduledFor?: string | null }): OrderAgreement | null {
  if (!choice) return null;
  const base = Date.parse(clock.scheduledFor || clock.occurredAt);
  if (!Number.isFinite(base)) return null;
  return {
    version: 1,
    expiresAt: new Date(base + VALID_HOURS * 3_600_000).toISOString(),
    facts: [
      ...(choice.dropoff ? [{ type: "dropoff" as const, place: choice.dropoff }] : []),
      ...(choice.window ? [{ type: "window" as const, ...choice.window }] : []),
    ],
  };
}

/** Releitura do que foi gravado no pedido; qualquer coisa fora do contrato é ignorada. */
export function readOrderAgreement(value: unknown): OrderAgreement | null {
  const raw = record(value);
  if (raw.version !== 1 || typeof raw.expiresAt !== "string" || !Number.isFinite(Date.parse(raw.expiresAt)) || !Array.isArray(raw.facts)) return null;
  const facts: OrderAgreement["facts"] = [];
  for (const item of raw.facts.map(record)) {
    const spot = item.type === "dropoff" ? place(item.place) : undefined;
    const window = item.type === "window" ? windowOf(item) : undefined;
    if (spot) facts.push({ type: "dropoff", place: spot });
    if (window) facts.push({ type: "window", ...window });
  }
  return facts.length ? { version: 1, expiresAt: raw.expiresAt, facts } : null;
}

export function describeAgreement(value: unknown): string[] {
  return (readOrderAgreement(value)?.facts ?? []).map((fact) => fact.type === "dropoff"
    ? DROPOFF_PLACES.find((item) => item.value === fact.place)!.phrase
    : `prefere receber entre ${fact.from} e ${fact.to} (não confirmado)`);
}

/** Próximas faixas de meia hora do mesmo dia, no horário de Brasília, a partir de uma hora de agora. */
export function preferredWindows(now: Date, count = 4): AgreementWindow[] {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const at = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const first = Math.ceil((at("hour") * 60 + at("minute") + 60) / 30) * 30;
  const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return Array.from({ length: count }, (_, index) => first + index * 30)
    .filter((start) => start + 30 <= 23 * 60 + 30)
    .map((start) => ({ from: clock(start), to: clock(start + 30) }));
}
