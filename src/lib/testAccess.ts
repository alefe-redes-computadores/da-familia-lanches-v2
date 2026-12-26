/**
 * A lista de contas liberadas para pedido de teste é privada. Fica fora de `settings/*` (leitura pública);
 * só o servidor lê e grava. `settings/loja.testAllowedEmails` é o lugar antigo, lido até a migração.
 */
export const TEST_ACCESS_DOC = "store_private/testAccess";

export function testEmailList(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.map((item) => String(item ?? "").trim().toLowerCase()).filter((item) => item.includes("@") && item.length <= 254))].slice(0, 50)
    : [];
}

/** O documento privado, quando existe, é a única autoridade (inclusive vazio). */
export function effectiveTestEmails(privateData: { emails?: unknown } | undefined, storeData: { testAllowedEmails?: unknown } | undefined): string[] {
  return testEmailList(privateData ? privateData.emails : storeData?.testAllowedEmails);
}
