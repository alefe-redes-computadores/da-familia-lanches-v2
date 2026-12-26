import { IS_HML } from "@/lib/buildInfo";

const address =
  "Rua Lázaro Martins Marciel (Rua 7), 164 - Jardim Quebec, Patos de Minas/MG";

// Homologação nunca expõe canal nem chave Pix reais: destinos claramente fictícios (.invalid não resolve).
export const BUSINESS_CONTACT = IS_HML
  ? {
      pixKey: "chave-pix-ficticia@hml.invalid",
      whatsappNumber: "5500000000000",
      whatsappUrl: "https://whatsapp.hml.invalid/ficticio",
      instagramHandle: "@dfl_homologacao_ficticio",
      instagramUrl: "https://instagram.hml.invalid/ficticio",
      address,
    }
  : {
      pixKey: "34997178336",
      whatsappNumber: "5534997178336",
      whatsappUrl: "https://wa.me/5534997178336",
      instagramHandle: "@dafamilia_patos",
      instagramUrl: "https://www.instagram.com/dafamilia_patos/",
      address,
    };

// O WhatsApp e o Instagram publicados são os da Central de canais; o valor fixo acima só vale até ela ser lida.
const live: { whatsappUrl: string; instagramUrl: string } = { whatsappUrl: "", instagramUrl: "" };
export function setLiveContact(urls: Partial<typeof live>): void {
  // Na homologação, nem um endereço real digitado na Central de canais substitui o fictício:
  // há caminhos que navegam por código (depois do pedido) e não passam pela barreira de cliques.
  const safe = (url?: string) => url && (!IS_HML || /^https:\/\/[a-z0-9.-]+\.invalid(\/|\?|$)/i.test(url)) ? url : "";
  live.whatsappUrl = safe(urls.whatsappUrl);
  live.instagramUrl = safe(urls.instagramUrl);
}
export const currentInstagramUrl = () => live.instagramUrl || BUSINESS_CONTACT.instagramUrl;

export function businessWhatsAppUrl(message?: string) {
  const base = live.whatsappUrl || BUSINESS_CONTACT.whatsappUrl;
  if (!message) return base;
  try {
    const url = new URL(base);
    // Só o link de conversa aceita texto pronto; um link curto é aberto como está.
    if (!/^(wa\.me|api\.whatsapp\.com)$/.test(url.hostname) && !url.hostname.endsWith(".invalid")) return base;
    const separator = url.search ? "&" : "?";
    return `${base}${separator}text=${encodeURIComponent(message)}`;
  } catch { return base; }
}
