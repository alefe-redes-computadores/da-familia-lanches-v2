# DFL Site — linha de base de desempenho (home e produto) e primeiras correções

## Método (comparável antes/depois)
- Build de produção servido por `next start` local; Chromium (Playwright), viewport 390×844 @2x, UA móvel.
- Rede emulada: 1,6 Mbps / 150 ms de latência; CPU 4× mais lenta. Mediana de 3 execuções. Scripts: `perf.js`, `cls*.js` (scratchpad da sessão; não versionados).
- **Limite importante:** o sandbox não alcança o backend real (Google/Firestore bloqueados, catálogo cai no fallback estático e aparecem os avisos "não foi possível atualizar o cardápio" e "manutenção"). Os números absolutos **não são de produção**; servem para comparar antes/depois no mesmo ambiente. Não há medição de campo (RUM) nem Lighthouse de produção.

## Linha de base (antes, HEAD `95b8795`)
| Métrica | Home `/` | Produto `/ofertas-da-familia/familia-uai` |
|---|---|---|
| FCP | 4188 ms (1ª medição atípica) | 740 ms |
| LCP | 4152 ms | 3712 ms |
| **CLS** | **0,256** | **1,017** |
| TBT (long tasks) | 506 ms (4) | 231 ms (4) |
| Requisições / transferido | 31 / 515 KB | 31 / 525 KB |
| JS / CSS / imagens | 352 / 64 / 86 KB | 361 / 69 / 81 KB |
| Chamadas `/api/` | 2 (`visual-campaigns`, `catalog`) | 2 (as mesmas) |

## Causas medidas e correções
1. **Produto — CLS 0,862 (rodapé):** durante "Abrindo o cardápio…" a página era curta e o rodapé aparecia na viewport; ao carregar, o rodapé era empurrado. Correção: estado de carregamento ocupa a viewport (`min-height:100dvh`).
2. **Produto — CLS 0,104 (aviso da loja, introduzido por mim no CX16):** o aviso entrava acima do herói. Correção: movido para abaixo do botão principal.
3. **Home — CLS ~0,23 (esqueleto):** o esqueleto de carregamento ficava acima das ofertas; ao sumir, as ofertas subiam 346 px. Correção: esqueleto abaixo das ofertas.

## Depois (mesmo método)
| Métrica | Home | Produto |
|---|---|---|
| **CLS** | **0,374 no sandbox** (avisos tardios) · **0,092 com avisos ocultos** vs **0,356 com avisos ocultos na ordem antiga** | **0,076** (de 1,017) |
| TBT | 376 ms | 237 ms |
| LCP | 968 ms | 3632 ms |
| Transferido | 515 KB (sem mudança) | 525 KB (sem mudança) |

Leitura honesta:
- **Produto:** ganho real e grande de estabilidade visual (1,017 → 0,076).
- **Home:** o ganho do esqueleto é real (0,356 → 0,092) quando não há avisos tardios. **No sandbox o CLS total subiu (0,256 → 0,374)**: com as ofertas agora no topo da viewport, os avisos de loja/catálogo que chegam depois (~300 ms e ~1,6 s) empurram uma área maior. Em produção, com loja aberta e catálogo carregando, esses avisos não existem; **não foi medido em produção**. Decisão sobre a mitigação: **não reservar espaço**. Os avisos (manutenção 74px, catálogo 87px) só existem com loja fechada/manutenção e só são confirmados após a resposta remota (`useShopStatus`); reservar antes disso deixaria 74–87px em branco em toda visita com a loja aberta (caso comum) e o ganho não é mensurável sem backend. Sem ganho provado, nada foi alterado.
- LCP/FCP variam entre execuções (a 1ª medição da home teve FCP atípico); não atribuo mudança de LCP a estas correções.
- **Não otimizado ainda:** JS ~352 KB e CSS ~64 KB por página (CSS da home é grande e há camadas sobrepostas de overrides), LCP do produto (imagem), 2 chamadas de API por página, tempo bloqueado (TBT ~0,2–0,5 s sob CPU 4×).
