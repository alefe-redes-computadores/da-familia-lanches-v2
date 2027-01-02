# Matriz das pranchas CX18–CX56 (aprovadas pelo dono)

Estados: A = implementado e certificado · B = implementado aguardando certificação · P = parcial · N = não implementado. Atualizar a cada lote.

| CX | Superfície | Estado |
|---|---|---|
| 18, 40 | Cabeçalho normal e compacto, abas de categoria | B |
| 19 | Menu hambúrguer | B |
| 20, 23, 24, 42, 43 | Personalização, cabeçalho do modal, adicionais, retiradas, combos | B |
| 21 | Etiquetas comerciais | B | desconto em etiqueta discreta com ícone; cores de campanha do Admin continuam valendo |
| 22 | Revisão do carrinho | B |
| 25, 26 | Meus pedidos (andamento e histórico) | B |
| 27, 28 | Conta e formulários | B |
| 29, 30 | Endereços (lista e cadastro) | B |
| 31 | Rodapé | B |
| 32 | Canais oficiais | B | corrigido em 26/12: o rodapé espremia as lojas lado a lado |
| 33 | Busca sem resultado | B |
| 34 | Conversa do Bão | B |
| 35 | Entrega não concluída / nova tentativa | B | ícone, endereço do pedido, valores e "Falar com a loja"; conferido no laboratório com pedido sintético |
| 36 | Bão Gestor | B | conferido no laboratório: cobertura, prioridade, atendimento e aprendizado |
| 37 | Retiradas no Admin | B | linhas com marcação à direita e contagem; conferido no laboratório a 320 e 412 px |
| 38 | Agendamentos (Admin) | B | conferido no laboratório |
| 39 | Relatórios | B | indicadores sem quadros; aviso de visão parcial; conferido no laboratório |
| 41 | Navegação inferior | B |
| 44, 45 | Checkout | B |
| 46 | Pedido em verificação (duplicidade) | B |
| 47 | Fidelidade (segmentos e histórico em linhas) | B |
| 48 | Notificações | B |
| 49 | Carregamento | B |
| 50, 51, 54 | Pedido registrado (Pix, cartão, dinheiro, agendado) | B |
| 52, 53, 55, 56 | Acompanhamento (entrega, retirada, desatualizado, concluído) | B |

"P" aqui significa: existe no produto, mas ainda não foi confrontado prancha a prancha ou difere dela.

## Lote 1 (24/12/2026)
- Menu lateral claro em linhas (CX19); categorias com sublinhado dourado (CX18/40); busca sem resultado com uma ação do Bão e o cardápio completo (CX33); retiradas em lista e grupos de adicionais sem caixas (CX24/42/43).
- Testes atualizados por evolução visual autorizada: menu (rótulo "Converse com o Bão", largura/rolagem em vez de medidas antigas) e busca vazia (sem botões repetidos; sugestões e saída preservadas).
- Conferido em laboratório a 360 px; falta homologação em aparelho.

## Lote 2 (24/12/2026)
- Pedido registrado: resumo em linhas (entrega/retirada, pagamento, troco), Pix em bloco próprio marcado "Pendente" (CX50/51). Meus pedidos: nomes das etapas já não se sobrepõem a 360 px.
- Conta, fidelidade, escolha de loja e botão do Bão: claros, em linhas, uma ação amarela (CX27, CX32, CX34, CX47).
- Acompanhamento (CX52, CX53, CX55, CX56): cartão de situação escuro com barra de etapas; retirada "Prontinho para buscar!" com "Como chegar"; sem atualização recente mostra só o último estado confirmado; entregue em destaque claro. CX54: o contrato público não informa o horário escolhido, então a tela não o inventa.

## Parecer "Cumulative Visual Reconciliation" (G01–G08), 24/12/2026

Precedência (G05): o desenho mais recente vale só para a composição que ele de fato revisou; não revoga funções, decisões nem contratos anteriores.

| G | Assunto | Estado | Evidência ou pendência |
|---|---|---|---|
| G01 | Nova entrega: quem já pagou não lê o total como nova cobrança | B | `RedeliveryBox`, `isOrderPaid`, `test-site-retentativa-valores` |
| G02 | CX36 complementa BG01–BG03, sem reduzir o Bão Gestor | B | tela atual mantém cobertura, prioridade, atendimento e aprendizado |
| G03 | Combos respeitam a personalização por unidade existente | B | conferido no laboratório: porções avulsas e "Em todos" preservados |
| G04 | Horário agendado no acompanhamento público | P | Site pronto e exibindo no horário da loja (`test-site-horario-agendado`); Entregas implementou (f121a0df); falta publicar Site e depois Entregas na HML |
| G05 | Regra de precedência | B | esta seção |
| G06 | Áreas sem desenho (acesso, visitante, campanhas, cupons, mensagens, privacidade, Admin, atualizações) | P | cobertura segue pelas matrizes anteriores |
| G07 | Validação no campo, contorno vermelho, tremor discreto, toque, formulário preservado | B | checkout, conta, endereços, catálogo, bairros, cupons, canais oficiais e funcionamento (`src/lib/fieldFeedback.ts`); ferramentas de conferência por identificador mantêm a mensagem |
| G08 | Ativos oficiais, fotos reais, logotipos e identidade R06 | B | nenhum ativo substituído nesta rodada |

Correção de registro: as linhas 25/26 e 29/30 estavam marcadas como prontas sem conferência; voltaram para P.

## Lote residual (24/12, noite)
Conferido no laboratório: 13 telas do Admin a 360 px sem transbordamento. Corrigido: aviso do Bão repetido no Cardápio; "1 pedidos" em Relatórios; Preferências em seções sem caixa; botão de Mensageria plano; indicador de abrir em "Resultados dos seus links". Desempenho da Home em laboratório (processador 4× mais lento, mediana de 5): maior elemento 1,20 s, abrir o Bão 577 ms, JavaScript 1330 KB; máquina de laboratório, sem comparação direta com medições anteriores e sem aparelho nem internet reais.

Dependem de fora: ensaio Site × Entregas nas duas HML (publicação na Vercel); "localização já confirmada" (contrato do Entregas); aviso no aparelho (chave desligada, só no domínio oficial); aparelho físico, homologação Muse e do dono; regras de operadora no fechamento (decisão do dono); BOT (etapa posterior).

## Lote "Residual Closure" (25/12/2026)
- Comparação lado a lado (laboratório, 360 px): CX37 (etapas do produto viraram abas de texto com traço), CX38 (conforme), CX39 (filtros sem caixa, escolhido em pílula neutra).
- Densidade do Admin: cabeçalho e resumo do Cardápio mais baixos; abas em uma linha.
- Continua valendo: falta homologação independente e em aparelho físico. G04 depende das duas publicações em HML; G06 (telas sem desenho) segue pelas matrizes anteriores.

## Rodada de 26/12/2026 (laboratório)
- Reconferido com captura atual: cabeçalho normal e compacto, carrossel, navegação inferior, rodapé (320 e 360 px), editor de produto (CX31, 360 px), retiradas de combo (CX17) e coleções do Bão (ER33).
- Corrigido: "+" de quantidade cortado no editor de combo; seção "O que vem no combo" sem caixa externa; botão "Alterar" da sacola com 44 px; editores de produto, categoria e adicional agora são janelas com Esc, foco preso e devolução do foco.
- Varredura de cortes a 320 px: telas do Admin, formulários do Cardápio e jornada do cliente sem controle cortado.
- Não reconferido prancha a prancha nesta rodada: as demais linhas, que seguem como B (sem homologação independente nem aparelho físico). G04 e G06 seguem P.

## Conferência das pranchas ER (26/12, laboratório com cliente logado)

Corrigido nesta rodada: "o que eu pedi mesmo?" ficava preso em "Conferindo seus pedidos" (histórico não era carregado); "esquece entrega, vou buscar" não era entendido (agora cartão de retirada, aplicado no checkout só ao toque do cliente); "quanto fica por pessoa?" depois de uma sugestão não respondia; "combo para quatro pessoas" perguntava qual combo em vez de sugerir; a busca tinha uma lista suspensa que cobria e repetia os resultados (ER09 pede uma superfície só).

## Reconferência GOLD × tela real — Bão (28/12/2026, laboratório local, 360 px)
Referências: capturas enviadas pelo dono com as composições do Bão (pagamento, horário, entrega, economia, orçamento, "qual vale mais").

| Cenário | Antes da correção | Situação |
|---|---|---|
| "Vocês aceitam Pix?" | conforme | B |
| "Quanto fica a entrega?" | conforme | B |
| Lanche com bacon mais barato, com e sem orçamento | conforme (título com outra redação) | B |
| Acrescentar ovo | conforme | B |
| "Qual vale mais a pena?" | conforme; sem as abas de critério da prancha à vista na primeira tela | P |
| "Montar para duas pessoas" | **errado**: repetia a resposta de um lanche | corrigido: um por pessoa, mantendo a montagem, e avisa quando passa do orçamento |
| "Vocês abrem no Ano Novo?" sem horário publicado conferido | parágrafo solto, sem ação | corrigido: título, explicação, ressalva e "Confirmar com a equipe"; o laboratório não tem horário semanal conferido, por isso ele não aparece |

Não conferido nesta passagem: retomada de simulação, demais famílias (cliente e Admin) e 320/430 px destes casos.

### Segunda passagem (28/12/2026) — combinação, grupo, retomada e Admin
- Combinação por lanche (combo de 5, bacon em dois) em 320 e 360 px: conforme as pranchas.
- Grupo com orçamento: a frase "2 lanches, 1 por pessoa" aparecia dentro do primeiro item, como se fosse dele. Corrigido.
- Reabertura da página: a janela do Bão ficava com moldura amarela inteira. Corrigido. A retomada "de onde paramos" em outro dia não foi conferida (mesma sessão restaura a conversa).
- Admin a 360 px (Gestão, Loja e horários, Fidelidade, Central de mídia, Mensageria, Preferências, Saúde da operação, Relatórios, Cardápio): padrão escuro coerente, sem defeito evidente; Central de mídia sem armazenamento no laboratório. Cozinha e detalhe do pedido não foram reabertos nesta passagem.
- Pendentes desta passagem, feitos na terceira (abaixo).

### Terceira passagem (28/12/2026) — cliente logado, checkout e cozinha (360 e 430 px)
- Meus pedidos, menu, Minha conta, endereços (com aviso de repetido), sacola, etapa de entrega do checkout, cozinha e detalhe do pedido no Admin: sem transbordamento.
- Corrigidos: "1 item" em pedido com dois lanches (agora soma unidades); aviso do rodapé do checkout com vão entre as linhas; "Total com entrega R$ 6,00" lia como total de 6 reais (agora "Total · entrega R$ 6,00").
- Depois: sacola, entrega, horários e pagamento a 320 px sem transbordamento; retomada do Bão de outro dia (320 e 360 px) conforme a prancha "Sua compra está quase pronta!".
- Corrigido: a conta com bacon já somado dizia "antes de adicionais".

### Quarta passagem (28/12/2026) — folhas restantes das pranchas (s01, s02, s04–s07, s09)
- Conferidas na tela real a 360 px: busca com "Você quis dizer", busca sem resultado, cabeçalho na rolagem, Bão sobre pagamento do pedido e troca de entrega por retirada; Admin em Campanhas, Cupons, Agendamentos, Canais oficiais e Entrega e taxas. Sem defeito evidente nem transbordamento.
- Não refeitos nesta passagem: editor de produto, novo cupom preenchido, cupons na vitrine (laboratório sem cupom) e banner de Natal (campanha em rascunho). Continuam com a certificação anterior, a confirmar pelo Muse.
