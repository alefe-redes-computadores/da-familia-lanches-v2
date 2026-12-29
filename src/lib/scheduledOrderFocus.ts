import { DAYS, DEFAULT_STORE_SETTINGS, type StoreSettings } from "./storeSchedule";

type StoreCalendar = Pick<StoreSettings, "timezone" | "schedule" | "exceptions">;
let calendar: StoreCalendar = DEFAULT_STORE_SETTINGS;
/** A agenda publicada pela loja (settings/loja), informada por quem a leu. */
export function rememberStoreCalendar(published?: StoreCalendar | null): void { calendar = published ?? DEFAULT_STORE_SETTINGS; }

const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
/** Decisão do dono (29/12/2026): depois do horário o pedido está atrasado; o preparo só é barrado quando termina o
 * expediente daquele horário, no fuso da loja. Sem expediente nesse dia, vale o fim do próprio dia. */
export function scheduleDeadline(stamp: number, store: StoreCalendar = calendar): number {
  const part = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: store.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(stamp)).map((entry) => [entry.type, entry.value]));
  const midnight = Date.UTC(Number(part.year), Number(part.month) - 1, Number(part.day));
  const at = Number(part.hour) * 60 + Number(part.minute);
  const offset = midnight + at * 60_000 - Math.floor(stamp / 60_000) * 60_000;
  const windowOf = (shift: number) => {
    const day = new Date(midnight + shift * 86_400_000), iso = day.toISOString().slice(0, 10);
    const exception = store.exceptions.find((entry) => entry.date === iso), usual = store.schedule[DAYS[day.getUTCDay()].key];
    const open = minutes(exception?.open ?? usual.open), close = minutes(exception?.close ?? usual.close);
    const enabled = exception?.closed ? false : exception?.open && exception?.close ? true : usual.enabled;
    return { enabled, open, close, overnight: close <= open };
  };
  const eve = windowOf(-1), today = windowOf(0);
  const end = eve.enabled && eve.overnight && at < eve.close ? eve.close
    : today.enabled && today.overnight && at >= today.open ? 1440 + today.close
    : today.enabled && !today.overnight && at < today.close ? today.close : 1440;
  return midnight + end * 60_000 - offset;
}
export function isExpiredSchedule(scheduledFor: unknown, now: number): boolean {
  const stamp = typeof scheduledFor === "string" ? Date.parse(scheduledFor) : Number.NaN;
  return Number.isFinite(stamp) && now >= scheduleDeadline(stamp);
}

/** V89 R3 — somente apresentação; não muda status nem consulta backend. */
export function isOverdueScheduledOrder(status: string, scheduledFor: unknown, now: number): boolean {
  if (status !== "Agendado" || typeof scheduledFor !== "string" || !Number.isFinite(now)) return false;
  const stamp = Date.parse(scheduledFor);
  return Number.isFinite(stamp) && stamp <= now;
}
