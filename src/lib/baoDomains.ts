// O que o Bão percebe em cada área do Admin. Regras puras sobre dados que a tela já leu: sem consulta nova,
// sem gravação, sem motor paralelo. Devolve null quando não há o que dizer: silêncio também é resposta.
export type BaoFinding = { title: string; text: string; tag?: "Atenção"; action?: string };

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function baoMedia(input: { failed: boolean; r2Available: boolean; githubAvailable: boolean; review: number } | null): BaoFinding | null {
  if (!input) return null;
  const { failed, r2Available, githubAvailable, review } = input;
  if (failed || (!r2Available && !githubAvailable)) return { tag: "Atenção", title: "Não consegui verificar suas imagens", text: "O armazenamento principal e a cópia de segurança não responderam. Ainda não dá para dizer quantos arquivos estão protegidos.", action: "Verificar de novo" };
  if (!r2Available || !githubAvailable) return { tag: "Atenção", title: "Só consegui ver um dos lados", text: `${r2Available ? "A cópia de segurança" : "O armazenamento principal"} não respondeu. Os números abaixo estão incompletos.`, action: "Verificar de novo" };
  if (review > 0) return { title: n(review, "imagem pede uma olhada", "imagens pedem uma olhada"), text: "Estão sem uso atual ou com retirada registrada. Nada é apagado sozinho.", action: "Ver para revisar" };
  return null;
}

export function baoReports(input: { partial: boolean }): BaoFinding | null {
  if (!input.partial) return null;
  return { tag: "Atenção", title: "Sua visão de vendas está parcial", text: "Os dados do Entregas não chegaram. Estes números são só dos pedidos do Site, não o total da operação.", action: "Tentar reconectar" };
}

export function baoIngredients(input: { eligible: number; missingIngredients: number; toConfirm: number; missingRemovals: number }): BaoFinding | null {
  if (!input.eligible) return null;
  if (input.missingIngredients > 0) return { title: "Vamos completar seu cardápio?", text: `Sem ingredientes, não consigo responder ao cliente nem oferecer retiradas em ${n(input.missingIngredients, "lanche", "lanches")}.`, action: `Ver ${n(input.missingIngredients, "lanche sem ingredientes", "lanches sem ingredientes")}` };
  if (input.toConfirm > 0) return { title: "Falta confirmar as listas", text: `Enquanto não confirmar, não posso garantir ao cliente que um ingrediente fica de fora em ${n(input.toConfirm, "lanche", "lanches")}.` };
  if (input.missingRemovals > 0) return { title: "Falta decidir as retiradas", text: `Em ${n(input.missingRemovals, "lanche", "lanches")} o cliente só consegue pedir a retirada pela observação.` };
  return null;
}
