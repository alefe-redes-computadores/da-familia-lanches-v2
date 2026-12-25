import { PartyPopper, Sparkles } from "lucide-react";
import type { CampaignDecoration } from "@/lib/visualCampaigns";

/** Enfeite pequeno e parado sobre a marca. A marca em si não muda; some quando a campanha termina. */
export function CampaignDecor({ kind, className }: { kind: CampaignDecoration | undefined; className?: string }) {
  if (!kind || kind === "none") return null;
  return <span className={className} data-decoration={kind} aria-hidden="true">
    {kind === "christmas" ? <svg viewBox="0 0 24 20" width="20" height="17" focusable="false">
      <path d="M3 15C5 6 11 1 17 3c3 1 4 4 4 8l-3-3c0 3 0 5 1 7Z" fill="#c62828" />
      <rect x="1" y="14" width="19" height="5" rx="2.5" fill="#fff" /><circle cx="21" cy="12" r="2.6" fill="#fff" />
    </svg> : kind === "newyear" ? <Sparkles size={16} strokeWidth={2.4} color="#ffcc24" /> : <PartyPopper size={16} strokeWidth={2.2} color="#ffcc24" />}
  </span>;
}
