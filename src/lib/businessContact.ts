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

export function businessWhatsAppUrl(message?: string) {
  return message
    ? `${BUSINESS_CONTACT.whatsappUrl}?text=${encodeURIComponent(message)}`
    : BUSINESS_CONTACT.whatsappUrl;
}
