# Bão nos momentos da compra — reconciliação B01–B19 (22/12/2026)

Fonte: `docs/one/originais/muse-mapa-momentos-bao-b01-b19.md`, conciliada com o código vigente da PR #188.
"Feito" foi conferido no código, por teste e no laboratório local com dados fictícios; **não é homologação física**.

Estados: **E** já existia · **F** feito nesta etapa · **P** parcial · **S** superado por solução melhor · **D** depende de dono, contrato ou homologação.

| B | Tema | Estado | O que vale hoje / o que falta |
|---|------|--------|-------------------------------|
| 01 | Entrada contextual | P | Aviso de falha de acompanhamento não aparece mais para quem nunca pediu. Faltam os atalhos "Só pra mim" / "Pra família" e o preço por pessoa no topo (quantas pessoas cada combo serve é dado do dono). |
| 02 | Oferta por pessoa | S | Mostra "R$ X por lanche" (conta exata), não "por pessoa": ninguém informou que 1 lanche é 1 pessoa. |
| 03 | Busca por intenção | F/P | Pessoas, orçamento e "em conta" usam o mesmo motor do Bão, na ordem pedida. "Sem X" segue na busca honesta por ingrediente cadastrado; erros de digitação comuns são corrigidos pelo léxico do cardápio. |
| 04 | Filtros que se explicam | P | A frase entendida aparece sob a busca, com "Limpar". Falta oferecer afrouxar um filtro quando dois zeram o resultado. |
| 05 | Cards comparativos | D | Microtexto de diferença e motivo do selo são redação comercial. |
| 06 | Bebida por litro | F | No card e na janela do produto, para toda bebida com volume no nome; sugere a embalagem maior da mesma bebida quando o litro sai mais barato. |
| 07 | Equivalência no modal | F | Só com ganho comprovado: lanche mais completo pelo mesmo preço, ou combo com a mesma quantidade mais barato. Nada muda sem o toque do cliente. |
| 08 | Retiradas estruturadas | F/D | Botões a partir dos ingredientes que o dono marcou como retiráveis; sem marcação, segue a observação. Sem promessa de alergia. |
| 09 | Retomar configuração | F/P | Reabrir o produto recupera adicionais, retiradas, observação e quantidade (só nesta aba). "Vistos por você" não mostra o resumo. |
| 10 | Complete por lacuna | E | A página do produto já não sugere combo nem bebida já incluída. A página e a janela continuam existindo (a página serve para compartilhar). |
| 11 | Sacola vazia | F | Mostra até dois itens vistos há pouco, disponíveis. |
| 12 | Checkout assistido | P/D | Há taxa, horários, agendamento e Pix em uma linha; o restante precisa de homologação com pedido simulado. |
| 13 | Verdade única de pedidos | E/F | Sem pedidos confirmados, a home não mostra o cartão de falha. |
| 14 | Fidelidade no gasto | S | A regra real do código conta **pedidos**, não "1 ponto por real" (o que o Muse viu não é a regra vigente). Uma linha na sacola quando faltam até 2 pedidos. |
| 15 | Conta como memória | P | Preferências do Bão existem; coleta no uso não foi feita (envolve consentimento). |
| 16 | Recompra | E/D | "Pedir de novo" existe no último pedido. Homologar com histórico fictício. |
| 17 | Busca + assistente | F/P | A busca entende intenção; a conversa do Bão continua para refinar e tirar dúvidas. |
| 18 | PWA e canais | E/P | Convite não atrapalha Pix pendente. O momento "2ª visita" não foi implementado. |
| 19 | Silêncio e confiança | E | Uma frase e uma ação, só com ganho calculável; regra seguida nas novidades. |

## Dependem do dono
- Marcar no Admin os ingredientes que cada lanche permite tirar (sem isso o B08 não aparece).
- Informar quantas pessoas cada combo serve, se quiser preço por pessoa.
- Redação de "por que é sugestão da casa".

## Proteção
`scripts/test-site-bao-contas.cjs` (registrado em `site-sales-protection.yml`).

## Atualização 22/12 — pontos do Guardian (G01 a G05)

- G01 comparação: considera retiradas, adicionais repetidos, recado livre (nesse caso fica calado), disponibilidade e escolhas obrigatórias.
- G02 memória: um rascunho por produto e por conta, por até 6 horas, conferido no cardápio ao voltar; sem telefone nem dados pessoais.
- G03 bebidas: ver item 06.
- G04 busca: um único vocabulário (apelidos, plural, erro de digitação) para vitrine, Bão e recomendações; frase com orçamento sem resultado mostra o valor real mais em conta.
- G05 fila do Admin: religa sozinha ao voltar à tela ou à internet, sem repetir alarme.
- Conferido em laboratório com dados fictícios (360 e 320 px). Não houve homologação em aparelho real.
