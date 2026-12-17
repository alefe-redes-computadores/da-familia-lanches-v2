# DFL — Confirmação das flags de quantidade de adicionais (2026-12-17)

Contexto: `main` = `b6380f6a` (PR #38, que também trouxe o contrato do PR #37). Deploy de produção `dafamilialanches` concluído com sucesso.

## 1. Declaração do proprietário (registrada como declarada)
O proprietário confirmou ter verificado **diretamente** as variáveis de ambiente do projeto `dafamilialanches` na Vercel: `DFL_ADDON_QUANTITY_V1` e `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1` **não existem** na configuração consultada. Informou também que o Guardian MASTER fez consulta independente e **não localizou** essas variáveis na resposta recebida.
Instrução do proprietário: **não criar nem ativar as flags neste momento.** Nada foi criado, alterado ou ativado.

## 2. Verificações feitas nesta sessão (independentes da declaração)
| Verificação | Resultado |
|---|---|
| Lista de variáveis via API da Vercel | Sem as flags entre as 100 retornadas; **resposta truncada (8 itens omitidos)**, portanto não prova a ausência. A ausência fica sustentada pela declaração do proprietário (§1). |
| JavaScript de produção | `"true"===process.env.NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1` aparece como expressão **não substituída**, idêntica ao build local sem a variável: a flag pública não estava definida no build. |
| Código (`src/lib/addonQuantity.ts`) | Ambas as flags exigem `=== "true"`. Variável ausente = `undefined` = **desligado**. |
| Execução do código real | Servidor: ausente, vazia, `false`, `1` e `TRUE` → `false`; só `true` → `true` (controle). Cliente sem a variável → `false`. |
| Comportamento sem a flag | `/api/orders` mantém `ADDON_DUPLICATE` (fail-closed); a UI não oferece seletor de quantidade; o snapshot do pedido só ganha `addonSelections` quando há repetição (inalcançável sem a flag). |
| Testes | `test-site-addon-quantity-v1.cjs` (9 cenários, flag OFF por padrão) e `test-site-addon-quantity-browser.cjs` (flag-off 390/412 e flag-on 412): PASS. |

Conclusão: **ausência das variáveis = recurso desativado por padrão.** Ativar exige autorização específica do proprietário.

## 3. Limites
- A confirmação de que as variáveis não existem na Vercel vem do proprietário; esta sessão não conseguiu listar as 8 variáveis omitidas.
- A consulta do Guardian MASTER às variáveis **não substitui a revisão independente do código** exigida pelo mandato; nenhuma revisão independente de código foi apresentada a esta sessão.
- Compatibilidade com os workers segue não verificada (Entregas: bundle + 110 checks; Finance: só busca estática).
