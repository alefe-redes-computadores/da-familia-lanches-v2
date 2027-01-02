"use client";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { BUSINESS_CONTACT } from "@/lib/businessContact";

/** WhatsApp da Central de canais; o publicado só vale até ela ser lida. */
export function StoreWhatsAppLink({ children }: { children: React.ReactNode }) {
  const url = useOfficialChannels().find((channel) => channel.id === "whatsapp" && channel.enabled)?.url || BUSINESS_CONTACT.whatsappUrl;
  return <a href={url}>{children}</a>;
}
