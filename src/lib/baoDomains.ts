// O que o Bão percebe em cada área do Admin. Regras puras sobre dados que a tela já leu: sem consulta nova,
// sem gravação, sem motor paralelo. Devolve null quando não há o que dizer: silêncio também é resposta.
export type BaoFinding = { title: string; text: string; tag?: "Atenção"; action?: string; code?: string };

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
  return { tag: "Atenção", title: "Sua visão de vendas está parcial", text: "O resumo da loja ainda não foi montado. Estes números são só dos pedidos do Site carregados aqui, não o total da operação.", action: "Montar o resumo" };
}

export function baoIngredients(input: { eligible: number; missingIngredients: number; toConfirm: number; missingRemovals: number }): BaoFinding | null {
  if (!input.eligible) return null;
  if (input.missingIngredients > 0) return { title: "Vamos completar seu cardápio?", text: `Sem ingredientes, não consigo responder ao cliente nem oferecer retiradas em ${n(input.missingIngredients, "lanche", "lanches")}.`, action: `Ver ${n(input.missingIngredients, "lanche sem ingredientes", "lanches sem ingredientes")}` };
  if (input.toConfirm > 0) return { title: "Falta confirmar as listas", text: `Enquanto não confirmar, não posso garantir ao cliente que um ingrediente fica de fora em ${n(input.toConfirm, "lanche", "lanches")}.` };
  if (input.missingRemovals > 0) return { title: "Falta decidir as retiradas", text: `Em ${n(input.missingRemovals, "lanche", "lanches")} o cliente só consegue pedir a retirada pela observação.` };
  return null;
}

export function baoCoupons(input: { welcomeOn: boolean; active: { code: string; expiresAt: number | null }[]; now: number }): BaoFinding | null {
  if (input.welcomeOn && !input.active.length) return { tag: "Atenção", title: "A loja anuncia boas-vindas sem cupom valendo", text: "A faixa de boas-vindas está ligada, mas não há cupom ativo. O cliente vai procurar um desconto que não funciona.", action: "Criar cupom" };
  const ending = input.active.filter((item) => item.expiresAt !== null && item.expiresAt - input.now < 3 * 86_400_000).sort((a, b) => a.expiresAt! - b.expiresAt!);
  if (!ending.length) return null;
  const days = Math.max(0, Math.ceil((ending[0].expiresAt! - input.now) / 86_400_000));
  return { title: ending.length === 1 ? `${ending[0].code} está no fim` : `${ending.length} cupons estão no fim`, text: `${ending[0].code} termina ${days <= 1 ? "em até um dia" : `em ${days} dias`}. Depois disso o cliente não consegue mais usar.`, action: `Revisar ${ending[0].code}`, code: ending[0].code };
}

export function baoLoyalty(input: { active: boolean; discountType: "fixed" | "percent"; discountValue: number; minOrder: number }): BaoFinding | null {
  if (!input.active || !(input.discountValue > 0)) return null;
  if (input.discountType === "fixed" && input.discountValue >= input.minOrder) return { tag: "Atenção", title: "O prêmio pode zerar um pedido", text: "O desconto é igual ou maior que o pedido mínimo: há pedido que sairia de graça. Confira se é isso mesmo.", action: "Ajustar o desconto" };
  return null;
}

export function baoDelivery(input: { zeros: number; total: number }): BaoFinding | null {
  if (!input.total || !input.zeros) return null;
  return { title: n(input.zeros, "bairro está sem taxa", "bairros estão sem taxa"), text: "Nesses endereços a entrega sai sem cobrança para o cliente. Se não for de propósito, ajuste antes do próximo pedido.", action: "Ajustar a primeira taxa" };
}

export function baoMessaging(input: { failed: number }): BaoFinding | null {
  if (!input.failed) return null;
  return { tag: "Atenção", title: n(input.failed, "aviso não chegou ao cliente", "avisos não chegaram aos clientes"), text: "Nas mensagens consultadas há falha de envio. Quem está esperando pode não saber do andamento do pedido.", action: "Ver as falhas" };
}

export function baoPendingPix(input: { waiting: number }): BaoFinding | null {
  if (!input.waiting) return null;
  return { title: n(input.waiting, "pedido espera o Pix há mais de 30 minutos", "pedidos esperam o Pix há mais de 30 minutos"), text: "Sem a confirmação, não dá para dar como pago. Vale conferir o extrato ou falar com o cliente.", action: "Abrir o mais antigo" };
}
