"use client";
import { useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { BaoNote } from "@/components/ui/BaoNote";
import { dflInput } from "@/components/ui/form/DflForm";
import { haptic } from "@/lib/haptics";
import { readComboSpeech } from "@/lib/comboSpeech";
import type { ComboChoice } from "@/lib/comboPlacement";
import type { ComboUnit } from "@/lib/comboRemovals";
import styles from "./ComboAsk.module.css";

/** Pedir ao Bão com as próprias palavras, dentro do combo. O que ele entende aparece nos quadros; o resto ele pergunta. */
export function ComboAsk({ units, addons, choice, max, onChange }: {
  units: ComboUnit[]; addons: ReadonlyArray<{ id: string; name: string }>; choice: ComboChoice; max: number; onChange: (next: ComboChoice) => void;
}) {
  const [text, setText] = useState("");
  const [reply, setReply] = useState("");
  const last = useRef<number[]>([]);
  const ask = () => {
    if (!text.trim()) return;
    haptic("step");
    const result = readComboSpeech(text, units, addons, choice, max, last.current);
    last.current = result.touched;
    if (result.done.length) { onChange(result.choice); setText(""); }
    const done = result.done.length ? `Pronto: ${result.done.join("; ")}.` : "";
    setReply([done, ...result.problems].filter(Boolean).join(" "));
  };
  return <div className={styles.ask}>
    <div className={styles.row}>
      <input className={dflInput} value={text} maxLength={160} aria-label="Pedir ao Bão uma mudança no combo" placeholder="Diga ao Bão: bacon no segundo lanche"
        enterKeyHint="send" onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); ask(); } }} />
      <button type="button" aria-label="Enviar ao Bão" disabled={!text.trim()} onClick={ask}><ArrowUp size={20} aria-hidden="true" /></button>
    </div>
    {reply && <div role="status"><BaoNote tone="light">{reply}</BaoNote></div>}
  </div>;
}
