# Inteligência nativa e autoridade de qualidade (25/12/2026)

Registro das determinações expressas do dono. Cumulativas com o AGENTS.md.

## Inteligência própria primeiro
- Não integrar IA externa agora é decisão estratégica e arquitetural do dono, não apenas de custo.
- A ausência de modelo externo não autoriza reduzir, adiar ou abandonar a evolução do Bão.
- Sem serviço pago, despesa recorrente ou envio de dados de clientes a terceiros sem autorização expressa.
- Um provedor futuro complementa uma fundação já madura, é substituível e não tem autoridade sobre dados, preços, pagamentos ou operações.
- Não confundir com crescer FAQ, condicionais ou expressões regulares por caso: mecanismos generalizáveis, testados com cardápios e frases inéditas.
- Aprendizado supervisionado não é treinamento automático de modelo; nenhuma política, permissão ou dado operacional muda sozinho.
- Limitação real é declarada com evidência reproduzível, alternativas, o que se alcança sem o serviço, benefício esperado, custo e impactos.

## Autoridade do caderno GOLD
Caderno "DFL SITE — Régua mínima GOLD" (GOLD01–GOLD16, ER01–ER36, 46 pranchas), patrimônio CX/HV e caderno vivo do Muse: piso vinculante.
Exemplos representam capacidades gerais. Design tem o mesmo peso de segurança, desempenho, arquitetura, funcionalidade, inteligência e integridade.

## Estado (classificação por requisito)
| Capacidade | Estado |
| --- | --- |
| Pedido da conversa: itens, quantidade, retirada/entrega, orçamento, pessoas, correção, "um sem X" (GOLD02/04) | implementado, aguardando certificação |
| Conta, preço por pessoa, comparação com foto (GOLD13/16, ER17/27/32) | implementado, aguardando certificação |
| Seleção com caixas, quantidades e "adicionar tudo" sem duplicar (GOLD13/14, ER34) | implementado, aguardando certificação |
| Preço coloquial e com adicional; frete por bairro (IM01) | implementado, aguardando certificação |
| Pedido por número e cancelado com recado público (GOLD08, ER16) | implementado; falta ensaio com conta real de homologação |
| Composição "sem/com" na conversa e na busca, com fichas e "Produtos / Perguntar ao Bão" (ER02/ER09) | implementado, aguardando certificação |
| Cancelamento no histórico como "Mensagem da equipe" (ER16) | implementado, aguardando certificação |
| Cupom recusado no rascunho; retirada exibida como "a caminho" | implementado, aguardando certificação |
| Retirada de ingrediente por lanche no combo (ER04/18): escolha estruturada conferida pelo servidor; Entregas recebe o mesmo recado | implementado, aguardando certificação; falta ensaio com o Entregas |
| Adicional por lanche no combo | implementado e conferido pelo servidor, aguardando certificação; falta ensaio com o Entregas |
| Voz configurável do Bão no Admin (ER22) | implementado, aguardando certificação: tom, variação, prévia, salvar e desfazer; vale em todas as famílias de resposta (opções, resposta direta, preço, comparação, entrega, ajuda, cupom, pergunta de volta, cumprimentos, busca e acompanhamento); avisos críticos e "não achei" ficam neutros |
| Diagnóstico causal e Escuta do cliente no Gestor (ER23–25) | implementado, aguardando certificação: elogio, sugestão, reclamação e causa da lacuna; guarda só tipo e item, nunca a frase (divergência da prancha, por privacidade) |
| Resposta do pedido em cartão com abas Andamento, Detalhes e Pagamento (ER12) | implementado, aguardando certificação |
| Consulta ao Entregas pela conversa | implementado, aguardando certificação: o Bão responde paradas, próximo, ocorrência e nova tentativa com o acompanhamento que o Entregas grava no pedido; falta ensaio integrado |
| Voltar do aparelho fecha sacola, item, checkout ou Bão | implementado, aguardando certificação |
| Relatórios e mensageria zerados; horário manual | conferidos em laboratório: pedido aparece nos relatórios (visão declarada parcial), mensageria não conta antes de consultar, "Aberto excepcionalmente" com fonte única; o cartão do último pedido já mostra fotos |
| Número do endereço "123" virando "1" | não reproduzido no laboratório |

Proteção: `scripts/test-site-bao-pedido-conversa.cjs`.

## Fundação visual (VF01–VF07, 25/12/2026)

Causas encontradas: letra mais pesada e fechada que a das pranchas; várias gerações de regras sobrepostas no item do cardápio (fotos que cresciam com o texto); resumo de busca e rodapé do Bão ocupando espaço permanente.

- Fonte: Plus Jakarta Sans, comparada nas mesmas telas (360 px) com Figtree, Quicksand, Outfit, Urbanist, DM Sans e Manrope. Fica pela legibilidade em texto pequeno e cinza, preços claros e densidade; a Quicksand parecia mais com as pranchas, mas enfraquecia o texto. 27 KB (Figtree: 20 KB). Números de largura fixa deixaram de valer para o site todo.
- Cardápio: uma única regra por item, foto quadrada de 96 px.
- Busca: categorias ocultas enquanto se procura; contagem em uma linha.
- Personalização (ER03/O3/O4): linhas com "Retirar", retiradas por lanche recolhidas, adicionais antes.
- Bão: opções em um botão junto ao campo.

Estado: implementado, aguardando certificação. Ainda sem comparação concluída: cabeçalho compacto (ER08), busca sem resultado (ER10), sacola, checkout, pedidos, fidelidade, conta, Admin e tema escuro.

## Pranchas prioritárias do "Design-to-Code Fidelity" (25/12/2026)

Conferência em laboratório (360 px, dados sintéticos). "Visual" e "experiência" são avaliação do executor, ainda sem homologação do Muse ou do dono. Aparelho físico não testado.

| Prancha | Funcional | Visual | Experiência | Falta |
|---|---|---|---|---|
| ER03 retirada parcial | implementado | implementado | implementado | o Gestor precisa informar as fatias de cada ingrediente; conferência em celular real |
| ER04 combo e adicionais | implementado | próximo da referência | implementado | conferência em 320/390/430 e computador; ensaio integrado com o Entregas do adicional por lanche |
| ER08 cabeçalho | implementado | próximo | implementado | fluidez em aparelho real |
| ER09 busca e Bão | implementado | próximo | implementado | conferência em computador |
| ER13 sacola | implementado | próximo | implementado | — |
| ER15 histórico | implementado | próximo | implementado | captura com conta real |
| ER18 combo por unidade | implementado | implementado (resumo "Lanche 1 / Lanche 2" na janela, 320 e 360 px) | implementado | conferência em celular real |
| ER29–36 respostas do Bão | implementado em comparação (barras sob pedido), coleção deslizante e atalhos de filtro | implementado, aguardando certificação | parcial | ER31/32/34 conferidas lado a lado em 25/12 (ressalva junto do subtotal; "tudo" só sem item pendente); falta homologação |

Não revisado nesta rodada: Admin e tema escuro, campanhas CP01–CP08, voz e diagnóstico do Gestor, consulta ao Entregas pela conversa, checkout em computador.

## Pedido composto no Bão (BA01–BA03, 25/12/2026)

Guarda o que entendeu (itens, quantidades, retiradas), pergunta só o que falta (bebida ou lanche sem nome, nome que o cardápio não tem, comparação com um lado desconhecido) e retoma sozinho. Núcleo em `src/lib/baoPlan.ts`, sem frase fixa; provado em `scripts/test-site-bao-pedido-conversa.cjs` com cardápio inventado e na tela em 360 px. Ainda não coberto: adicionais como entidade do pedido composto (continuam escolhidos na tela do item), restrições alimentares combinadas com a conta, e o ensaio com o Entregas (BA05).

## Campanhas sazonais (CP01–CP08, 25/12/2026)

| Requisito | Estado |
|---|---|
| CP01 período, horário, arquivar, duplicar, encerramento automático | implementado, aguardando certificação |
| CP02 banner, enfeite da marca, saudação do Bão, confirmação e acompanhamento no Site | implementado, aguardando certificação |
| CP03 mensagens por evento | parcial: gravadas no aviso de pedido recebido, em preparação, pronto e retirada concluída; "confirmado" não tem evento; "saiu para entrega" e "concluído" nascem no Entregas |
| CP04 tela do Gestor e prévias | implementado, lista ordenada por situação |
| CP05 Bão reconhece a campanha | implementado, aguardando certificação: saudação e, ao pedir promoções, ofertas cadastradas na campanha primeiro |
| CP06 modelos Natal e Ano Novo | implementado como rascunho editável |
| CP07 ensaio integrado | o robô **candidato** (desligado, não publicado) passou a ler o campo e foi ensaiado com envio simulado (27/12); o robô em produção não lê |

### Contrato para o robô (levar ao Guardian; nada foi alterado fora do Site)

O aviso ganha, só quando há campanha no ar com aquela mensagem ligada, o campo opcional `payload.campaign_message = { campaign_id, moment, text }`. O texto já vem preenchido, sem HTML, até 280 caracteres, fixado na criação (retentativa repete). O robô deve acrescentá-lo ao fim da mensagem operacional, sem substituir nenhum dado, e ignorar quando ausente. Não verificado: se o robô atual aceita o campo desconhecido.

## Pontos residuais do parecer do Guardian (captura enviada pelo dono em 25/12/2026)

Parecer do Guardian, não homologação. Estado em laboratório local:

| Ponto | Estado | O que falta |
| --- | --- | --- |
| Cabeçalho inicial × rolagem | capturado em 360 px, sem sobreposição | conferência lado a lado com a referência e em celular real |
| Contraste dos textos | medido no laboratório a 360 px: 7 telas do cliente e 16 do painel; corrigidos data do topo, contador do histórico e contadores vermelhos | telas internas (formulários e janelas) e texto sobre imagem |
| Controles de quantidade | padronizados em um componente | conferência em celular real |
| Preços e descontos no carrossel | contraste aprovado | avaliação visual no celular real |
| Campanhas: proporção e prioridade comercial | conferida em 320, 360 e 430 px; título e enfeite corrigidos | decidir se o banner não empurra demais as ofertas |
| Bão: inteligência efetiva | corrigidas perguntas de preço e de compartilhar que viravam ingrediente | homologação independente |
| Rodapé compacto | composição não alterada | conferência terminal |

## Atualização — composição de intenção, quantidade e voz (25/12)
- Pergunta composta mantém assunto, preço, ingredientes, restrições, pessoas e contexto (`lib/baoOffers`, teste `test-site-bao-composicao`). Implementado, aguardando certificação.
- Controle de quantidade único (`components/ui/form/DflQuantity`) em sacola, personalização, adicionais, fatias, plano do Bão e Gestor. Substitui o ponto residual "Seletores".

- Combinado com o cliente (Site → Entregas): implementado aguardando certificação; ver `docs/DFL-ONE-COMBINADO-CONTRATO-SITE-20261225.md`.

## Candidata consolidada de 25/12/2026 (segunda)
Depois de 8a063ec: combinado com o cliente (ponta a ponta no laboratório do Site), ER32/34, "N lanches Fulano" sem pergunta extra, ícones Lucide no editor, contraste de textos e preços antigos, Bão leva ao combinado, contrato proposto das mensagens de retentativa.
Abertos: rótulo "não confirmado" da janela no cartão do Entregas; ensaio com os dois apps publicados; modelos de mensagem no robô; homologação independente.


Terminal Continuity (25/12): cabeçalho conforme ER08, rodapé conferido com a prancha CX31, editor de produto na ordem da CX31; ER31 (respostas em componentes próprios: coleção, comparação, cálculo, seleção, linhas) conferido; ER33 como coleção com selo "Contém". O leitor do Entregas (commit 6855bef2, ainda fora da HML dele) entende o envelope do Site e escreve a janela como "não confirmado". Falhas locais investigadas: as quatro passam quando rodadas como a CI roda (a do endereço público precisou liberar o domínio na rede do laboratório e usar NODE_USE_ENV_PROXY=1); eram do ambiente, não regressões.

Candidata consolidada após o Terminal Continuity: código de 7c66d00 (9/9 checagens verdes). Referência anterior preservada: d00c153, implantação dpl_76Kp341phtF4TB2SLfQMQQnMiRbP. Sem merge, produção, campanha ativada ou mensagem real.

Parecer do Guardian (25/12, capturas): atalhos acompanham a descoberta por ingrediente; comparação com frase de abertura, composição nos cartões, economia e ingredientes recolhidos; personalização de combo (CX17) com abas em uma linha, resumo por lanche separando o que entra do que sai e verbos "Retirar/Adicionar/Desfazer". Aguardando certificação.
Contrato Site × Entregas conferido em 26/12 no laboratório: os eventos reais de um pedido simples e de um combo com personalização por lanche foram lidos pelo código do Entregas (commit 6855bef2), com mesmo identificador, valor, itens, bebida do combo e janela "não confirmado". A HML publicada do Entregas ainda não tem essa leitura.
Toque, nomes e desempenho (26/12, laboratório com rede lenta e processador 4x mais fraco, 360 px): nenhum controle sem nome nas telas de cliente conferidas (início, rolagem, rodapé, item, sacola, checkout, Bão); "Alterar" na sacola passou a 44 px; os pontos do carrossel seguem em 24 px (mínimo de acessibilidade). Primeira visita: maior conteúdo em 6,7 s e salto 0,19, quase todo do espaço reservado para aviso da loja quando não há aviso; segunda visita: 0,9 s e 0,007. Laboratório não é medição de usuário real.
Abertura (26/12, mesmo laboratório): a campanha e o aviso da loja passaram a ir no HTML e a foto da oferta é pedida no tamanho do quadro (390 px, antes 1080 px). Maior conteúdo de 6,7 s para cerca de 1,2 a 1,9 s; salto de 0,19 para 0,008 (aberta), 0,004 (com aviso) e 0,002 (Modo Plataforma). Falta medir na HML e em aparelho real.
