/**
 * Chave Pix: mexe com dinheiro. Fica em `store_private/pix`, que nenhum navegador lê ou grava;
 * só o servidor, por rota do administrador permanente. Cada pedido guarda a chave que recebeu.
 * Sem cadastro, vale a chave que o Site já usava: nada muda sozinho.
 */
export const PIX_KEY_DOC = "store_private/pix";
export const PIX_KEY_TYPES = { telefone: "Telefone", cpf: "CPF", cnpj: "CNPJ", email: "E-mail", aleatoria: "Chave aleatória" } as const;
export type PixKeyType = keyof typeof PIX_KEY_TYPES;

const checkDigits = (digits: string, weights: number[]) => {
  const rest = weights.reduce((sum, weight, index) => sum + Number(digits[index]) * weight, 0) % 11;
  return String(rest < 2 ? 0 : 11 - rest);
};
const range = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, index) => from - index);

/** Devolve a chave no formato guardado, ou "" se não for uma chave válida do tipo escolhido. */
export function validPixKey(type: unknown, raw: unknown, homologation = false): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value || value.length > 120) return "";
  // Homologação nunca aceita destino real: só chave fictícia em domínio que não existe.
  if (homologation) return type === "email" && /^[^\s@]+@[^\s@]+\.invalid$/i.test(value) ? value.toLowerCase() : "";
  if (type === "email") return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value) && !value.endsWith(".invalid") ? value.toLowerCase() : "";
  if (type === "aleatoria") return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value.toLowerCase() : "";
  if (!/^\+?[\d\s().\/-]+$/.test(value)) return "";
  const digits = value.replace(/\D/g, "");
  if (type === "telefone") {
    const national = digits.length > 11 && digits.startsWith("55") ? digits.slice(2) : digits;
    return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(national) ? (value.startsWith("+") ? `+${digits}` : digits) : "";
  }
  if (/^(\d)\1+$/.test(digits)) return "";
  if (type === "cpf") return digits.length === 11 && digits[9] === checkDigits(digits, range(10, 2)) && digits[10] === checkDigits(digits, range(11, 2)) ? digits : "";
  if (type === "cnpj") return digits.length === 14 && digits[12] === checkDigits(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) && digits[13] === checkDigits(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) ? digits : "";
  return "";
}

/** Chave vigente. Documento ausente: a publicada antes. Documento ilegível: nenhuma (nunca adivinhar destinatário). */
export function currentPixKey(data: { key?: unknown } | undefined, published: string): string {
  if (!data) return published;
  return typeof data.key === "string" && data.key.trim() ? data.key : "";
}
