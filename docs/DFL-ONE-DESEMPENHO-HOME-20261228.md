# Desempenho da página inicial (28/12/2026)

Laboratório local com emuladores, build de produção, medido por arquivo de origem (mapas de código). Não é medição da HML nem de aparelho físico.

## Código baixado na abertura (gzip)
| Versão | KB |
|---|---|
| main (no ar) | 349 |
| candidata antes | 387 |
| candidata depois | 373 |

**Origem do aumento:** motor de busca e do Bão carregado na abertura (~13 KB, agora sob demanda), vitrine com mais estados (+10 KB líquido sobre a página antiga), canais oficiais (+4 KB) e peças novas pequenas. O catálogo reserva saiu do pacote (−4 KB). React, Next e Firebase não mudaram de forma relevante.

**Mudança:** `lib/homeSearch.ts` carrega no primeiro foco ou texto da busca (`hooks/useHomeSearch.ts`); preço por unidade e contagem de lanches foram para módulos pequenos. Nenhuma função retirada. Sem rede, a busca filtra pelo nome.

## Carregamento (celular simulado: processador 4x mais lento, rede 1,6 Mbps, 150 ms; mediana de 5)
| Medida | main | candidata |
|---|---|---|
| Primeira pintura | 1096 ms | 1088 ms |
| Maior conteúdo visível | 3376 ms | 1596 ms |
| Travamento da página (soma) | 332 ms | 345 ms |
| Salto de layout | 0,180 | 0,009 |
| Primeira busca até o resultado | 398 ms | 354 ms |

**Restante (+24 KB):** funções autorizadas visíveis na abertura. Não há ganho comprovado em adiá-las.
