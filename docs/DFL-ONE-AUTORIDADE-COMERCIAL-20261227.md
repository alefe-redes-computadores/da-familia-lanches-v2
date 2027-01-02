# Autoridade comercial e fechamento de experiência (PR #188)

Base avaliada: `eb5f69e` (PARCIAL — HOLD). Nada publicado, sem merge, sem produção, sem envio real, sem migração.
Não recebidos pelo executor: "Parecer MASTER eb5f69e.md" e o complemento "P0 Order Composition & Communication Master".

## Achados, causa e estado

| Item | Causa comprovada | Correção | Estado |
|---|---|---|---|
| 04 cobrança residual | No modo "nos N lanches" o contador mostrava 0 para porção avulsa ainda cobrada, e a distribuição não era gravada | Porção avulsa visível com valor, completar ou retirar; distribuição por lanche gravada | Conferido no navegador (390 e 320 px) |
| 03 composição | Cada tela montava a sua | Autoridade única em centavos e um quadro para cliente e Admin; impressão e evento usam a mesma conta | Quadro conferido em página de laboratório; no Admin real não (login do emulador depende de host bloqueado) |
| 05 cupom no Bão | Bão só conhecia o cupom de boas-vindas | Código citado é conferido pela regra do pedido, sobre a sacola atual | Conferido no navegador |
| 05 grupos | Montagem ignorava combos; "monta pra gente" virava filtro de ingrediente; produto ausente virava "não entendi" | Combo entra quando mais barato; filtro corrigido; diz o que não tem | Conferido no navegador |
| 06 cupom futuro | Data em texto/número era ignorada pela tela; vitrine do painel aceitava futuro | Uma conversão de data; vitrine barra futuro | Testes de comportamento |
| 02 identidade (F7) | Carga fictícia dava 14 pedidos com 6 nomes à conta de teste | Um dono por identidade; leitura por dono já era a regra | Vale para carga nova; dados já gravados na HML não foram alterados |
| 02/09 soma 33,99 × 38,99 | Pedido fictício: itens 33,99 + entrega 5,00; a tela não mostrava a entrega | Quadro mostra entrega | Coberto pelo item 03 |
| 09 ficha "R$ 0" | Valor comprado conta só finalizados, sem dizer | Critério escrito na ficha (finalizados, em aberto, cancelados) | Teste |
| 07 Centro/Equipe (F2) | Centro só por endereço direto `/hml`; "Equipe" são as contas de teste dentro dele | Entrada no painel autenticado, só na HML; nada no cliente | Teste |
| 08 canais (F9) | Rota de retirada tinha endereço fixo; contato sem aviso autorizado sem identificação | Usa o endereço cadastrado; botão diz "só sobre o pedido" | Parcial: bloqueio externo segue pelas barreiras da HML; integração não aferida |

## Por que os testes não pegaram
- Conferiam presença de função/classe, não o que a pessoa vê (porção zerada e cobrada).
- O teste da carga fictícia exigia todos os pedidos na conta de teste: congelava o defeito.
- Cupom só era testado com data no formato do banco e Bão só com o cupom de boas-vindas.
- Cada superfície tinha seu próprio desenho de composição, sem gate comum.

## Paridade
| Dado | Cliente | Admin | Entregas | BOT |
|---|---|---|---|---|
| Itens, adicionais, distribuição, totais | autoridade única | autoridade única | recebe `addonDistribution` (campo novo, opcional); leitura não confirmada | texto composto fora deste repositório; não aferido |
| Cupom | regra do servidor | vitrine sem futuro | não se aplica | não aferido |

## Desempenho (laboratório, página inicial, celular emulado com processador 4× mais lento, mediana de 5)
| Versão | Maior conteúdo | JavaScript | CSS |
|---|---|---|---|
| eb5f69e | 0,39 s | 450 KB | 70 KB |
| PR atual | 0,40 s | 452 KB | 69 KB |

Sem diferença relevante; é laboratório local, não a HML.

## Contratos
Sem migração. Evento de pedido ganha, por item, `addonDistribution?: [{addonId, mode, perUnit, units, unassigned}]`; `selectedAddons` continua expandido.

## Bloqueios externos
Entregas e BOT (integração não aferida), documentos não recebidos, publicação na HML e produção (autorização do dono).

## Roteiro de re-homologação (Muse)
1. Combo com 5 lanches: 1 porção, mudar para "Nos 5 lanches": a porção avulsa aparece com o valor; completar; tirar; conferir o total.
2. Fazer o pedido e abrir detalhes no cliente e no Admin: mesma composição, "1 em cada lanche", mesmos totais.
3. No Bão, perguntar por um cupom ativo, por um futuro e por um inexistente, com sacola cheia e vazia.
4. Pedir montagem para um grupo com orçamento; perguntar por produto que não existe.
5. Painel da HML: abrir o Centro de Homologação; no cliente não há atalho.
6. Carga fictícia nova (se o dono autorizar refazer): cada conta vê só os próprios pedidos.

## Complemento "Order Composition & Commercial Intelligence" (27/12/2026)

| Item | Situação | Evidência |
|---|---|---|
| Composição estruturada no evento (`itens[].composition`) | Implementado | `test-site-composicao-contratada` (coletivo, individual, 2 combos, retirada, legado) |
| Escolha do lanche na origem (combo) | Implementado | laboratório 320/360: botão bloqueado até escolher |
| Admin real (lista, detalhe, aba Itens) | Conferido no emulador, 360/412 | `tools/admin-local`; adicional antigo agora somado, sem inventar preço |
| Aviso de pedido novo cobria o fechar do detalhe | Corrigido | medição: gaveta começa abaixo do aviso |
| Isolamento entre contas | Conferido nas regras | `tools/hml-rules-lab`: 41 e 60 verificações |
| Bão: grupo com orçamento, complementos | Implementado | laboratório 320/360; `test-site-bao-simulacao` |
| Mensagem de pedido do Site | Quantidade agrupada; "em cada um" quando há mais de um | `src/lib/orderWhatsApp.ts` |
| Mensagens do Entregas e do BOT | BLOCKED EXTERNAL | fora deste repositório; sem integração aferida |
| Cozinha e produção no Entregas | BLOCKED EXTERNAL | sem leitura comprovada do campo `composition` |

Contrato: `composition` (aditivo) substitui `addonDistribution`, que nunca foi publicado nem lido. Sem migração.
Vale para cada um dos `quantity` combos; `selectedAddons` continua expandido e a observação mantém a frase dos lanches.
Muse: repetir combo com um adicional (escolher o lanche), "Nos N lanches", grupo de N pessoas com orçamento, e o detalhe do pedido no Admin.

## Publicação na homologação (27/12/2026)

- Autorizada pelo dono no mandato "Cumulative Order Composition & Commercial Intelligence", condicionada ao fim da rodada anterior.
- Condição conferida: parecer sobre a `eb5f69e` já emitido (parcial, em espera) e nenhum registro de uso da HML nos 55 minutos anteriores (retenção de 1 hora).
- Código: o de `a06822a` (11 verificações verdes). Este commit só acrescenta este registro.
- Substitui a `eb5f69e` (`dpl_EMb1aLVYY6KjWUJcwnDxxSNxoCRu`, guardada para retorno). Sem seed, sem reset, sem mensagem real; contas e pedidos de teste preservados.
- Publicação não é aprovação: aguarda a homologação do Muse.
