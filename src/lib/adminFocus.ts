/** Leva o gestor direto ao produto ou cadastro que precisa de atenção, e lembra de onde ele veio. Só na memória da
 * aba: nada é gravado e nenhum cadastro novo é criado. */
export type AdminAnchor = "cadastro" | "pagamentos" | "funcionamento";
export type AdminFocus = { productId?: string; anchor?: AdminAnchor };
let pending: AdminFocus | null = null;
let origin: string | null = null;

export const setAdminFocus = (focus: AdminFocus) => { pending = focus; };
/** Só olha, sem consumir (a tela filha se prepara antes de a página rolar até ela). */
export const peekAdminFocus = (kind: keyof AdminFocus) => pending?.[kind] ?? null;
/** Entrega uma vez: quem consome o foco limpa, para não reabrir sozinho depois. */
export function takeAdminFocus(kind: keyof AdminFocus, value?: string): string | null {
  const found = pending?.[kind];
  if (!found || (value && found !== value)) return null;
  pending = null;
  return found;
}
/** Tela do Bão Gestor para onde voltar depois de resolver. */
export const rememberBaoView = (view: string | null) => { origin = view; };
export const takeBaoView = () => { const found = origin; origin = null; return found; };
