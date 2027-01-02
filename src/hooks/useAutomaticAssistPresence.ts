"use client";

import { useEffect, useState } from "react";

/** Only unsolicited assistance is delayed. Explicit search/help remains available.
 * A continuous eligible interval restarts when the customer focuses an editor,
 * switches tabs, or another surface takes priority. No persistence or network.
 */
export function useAutomaticAssistPresence(eligible: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    let frame: number | undefined;
    const stop = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
    };
    const quiet = () => {
      const node = document.activeElement;
      return eligible && document.visibilityState === "visible" &&
        !(node instanceof HTMLElement && node.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'));
    };
    let wasQuiet: boolean | undefined;
    const sync = () => {
      const next = quiet();
      if (next === wasQuiet) return;
      wasQuiet = next;
      stop();
      setReady(false);
      if (next) timer = window.setTimeout(() => {
        timer = undefined;
        if (quiet()) setReady(true);
      }, 30_000);
    };
    const onBlur = () => {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(sync);
    };
    sync();
    document.addEventListener("focusin", sync);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stop();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      document.removeEventListener("focusin", sync);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [eligible]);
  return eligible && ready;
}
