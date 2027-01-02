"use client";

import { useState } from "react";
import type { OrderScheduleSlot } from "@/lib/orderScheduling";
import { openScheduleDay, scheduleDays } from "@/lib/scheduleDays";
import styles from "./SchedulePicker.module.css";

export function SchedulePicker({ slots, value, onSelect }: { slots: readonly OrderScheduleSlot[]; value: string; onSelect: (value: string) => void }) {
  const [picked, setPicked] = useState("");
  const days = scheduleDays(slots);
  const open = openScheduleDay(days, picked, value);
  if (!open) return null;
  return <div className={styles.root}>
    <div className={styles.days} role="group" aria-label="Escolha o dia">
      {days.map((day) => <button type="button" key={day.date} aria-pressed={day.date === open.date} aria-label={`${day.title}${day.available ? "" : ", lotado"}`} data-full={!day.available} onClick={() => setPicked(day.date)}>
        <span>{day.weekday}</span><b>{day.day}</b><span>{day.available ? day.month : "Lotado"}</span>
      </button>)}
    </div>
    <p className={styles.title} aria-live="polite"><strong>{open.title}</strong><span>{open.available === 1 ? "1 horário" : `${open.available} horários`}</span></p>
    <div className={styles.slots}>
      {open.slots.map((slot) => {
        const availability = slot.label.split(" · ").slice(2).join(" · ");
        return <button type="button" key={slot.value} disabled={slot.disabled} aria-pressed={value === slot.value} onClick={() => onSelect(slot.value)}>
          <strong>{slot.time}</strong><span>{availability || (slot.disabled ? "Lotado" : "Disponível")}</span>
        </button>;
      })}
    </div>
  </div>;
}
