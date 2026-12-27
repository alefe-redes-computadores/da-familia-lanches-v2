export type OrderScheduleSlot = {
  value: string;
  date: string;
  time: string;
  label: string;
  disabled?: boolean;
};

const DAY_LABELS = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"] as const;

function weekday(key: string) {
  const [year,month,day] = key.split("-").map(Number);
  return new Date(Date.UTC(year,month-1,day,12)).getUTCDay();
}

function br(key: string) {
  const [year,month,day] = key.split("-");
  return `${day}/${month}/${year}`;
}

function todayKey() {
  const data = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get=(type:string)=>data.find((part)=>part.type===type)?.value??"";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function getOrderScheduleSlots(): Promise<OrderScheduleSlot[]> {
  const response = await fetch("/api/orders/schedule-slots", {
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null) as {
    ok?: boolean;
    slots?: Array<{
      value: string;
      date: string;
      time: string;
      disabled?: boolean;
      left?: number;
      reserved?: number;
    }>;
  } | null;

  if (!response.ok || !payload?.ok || !Array.isArray(payload.slots)) {
    throw new Error("SCHEDULE_UNAVAILABLE");
  }

  const today = todayKey();

  // Filtra horarios duplicados/incompletos sem mudar a autoridade da API.
  const seen = new Set<string>();
  const validSlots = payload.slots.filter((slot) => {
    if (!slot || typeof slot.value !== "string" || typeof slot.date !== "string" ||
        typeof slot.time !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(slot.date) ||
        !/^\d{2}:\d{2}$/.test(slot.time) ||
        !slot.value.startsWith(`${slot.date}T${slot.time}`) || seen.has(slot.value)) return false;
    seen.add(slot.value);
    return true;
  });
  return validSlots.map((slot) => {
    const left = Math.max(0, Number(slot.left) || 0);
    const dayLabel = slot.date === today
      ? "Hoje"
      : `${DAY_LABELS[weekday(slot.date)]} ${br(slot.date)}`;

    return {
      value: slot.value,
      date: slot.date,
      time: slot.time,
      disabled: slot.disabled === true,
      label:
        slot.disabled
          ? `${dayLabel} · ${slot.time} · Lotado`
          : Number(slot.reserved) > 0
            ? `${dayLabel} · ${slot.time} · ${left === 1 ? "última vaga" : `${left} vagas`}`
            : `${dayLabel} · ${slot.time}`,
    };
  });
}

export function scheduleHumanLabel(value: string) {
  // Horário em formato universal (Entregas) vira o horário da loja (Brasília, -03:00) antes de ser lido.
  const utc = /(?:Z|\+00:00)$/.test(value) ? Date.parse(value) : NaN;
  if (Number.isFinite(utc)) value = new Date(utc - 3 * 3600000).toISOString();
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return match ? `${match[3]}/${match[2]} às ${match[4]}:${match[5]}` : value;
}
