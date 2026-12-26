"use client";

import { useBaoSources } from "@/components/layout/bao-chat/useBaoSources";
import { useBaoAnswers } from "@/components/layout/bao-chat/useBaoAnswers";
import { useBaoContinuity } from "@/components/layout/bao-chat/useBaoContinuity";
import { useBaoAsk } from "@/components/layout/bao-chat/useBaoAsk";
import { useBaoCards } from "@/components/layout/bao-chat/useBaoCards";
import { useBaoPlanCards } from "@/components/layout/bao-chat/useBaoPlanCards";
import { BaoConversationView } from "@/components/layout/bao-chat/BaoConversationView";
import type { Props } from "@/components/layout/bao-chat/baoChatShared";

/** Conversa do Bão: o cliente diz o que quer e o Bão separa opções do cardápio confirmado. O que já foi dito (pessoas, orçamento,
 * bebida, restrições) continua valendo enquanto o assunto é o mesmo; intenção nova começa limpa. Nunca cria pedido, nunca altera
 * o carrinho e nunca promete preço ou economia que o cardápio e as regras publicadas não sustentem. */
export function DFLAssistOffers(props: Props) {
  const s0 = useBaoSources(props);
  const s1 = useBaoAnswers(s0);
  const s2 = useBaoContinuity(s1);
  const s3 = useBaoAsk(s2);
  const s4 = useBaoCards(s3);
  const model = useBaoPlanCards(s4);
  return <BaoConversationView model={model} />;
}
