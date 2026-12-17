# DFL — Contrato de quantidade por adicional v1 (VIS-CX02)

Status: implementado no Site, **DESLIGADO por padrão** nos dois lados. Não homologado com Entregas/Gestor/impressão física. Sem migration, sem variável alterada, sem deploy.

## Contrato
- Representação canônica: **lista expandida de unidades** em `selectedAddons` ("2 ovos + bacon" = `[ovo, ovo, bacon]`). Nenhum campo obrigatório novo no fio.
- Limites comerciais (mín/máx geral e por grupo) contam **unidades**. Teto técnico 20 (já existente).
- Servidor (`/api/orders`): repetição só é aceita com `DFL_ADDON_QUANTITY_V1=true`; com a flag OFF o erro continua `ADDON_DUPLICATE` (409), exatamente como antes. Preço sempre recalculado no servidor (unidades × preço do catálogo); `PRICE_CHANGED` se o cliente divergir. Idempotência inalterada.
- Snapshot do pedido: `selectedAddons` (expandido, legado-compatível) **+** `addonSelections:[{id,name,price,quantity}]` e `addonContractVersion:1`, **somente** quando há repetição. Pedidos sem repetição permanecem idênticos.
- Cliente: seletor −/quantidade/+ só com `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1=true` e produto sem grupos; com a flag OFF mantém o toggle atual. Carrinho/checkout/histórico/bobina agrupam ("2× Ovo"); `cartId` já distingue combinações.
- Recompra: com a flag ON aceita unidades repetidas; com a flag OFF um pedido com repetição vai para revisão (omitido com aviso), nunca silenciosamente alterado.

## Compatibilidade por consumidor
| Consumidor | Efeito com repetição | Estado |
|---|---|---|
| Gestor / OrderCard | agrupa "2× Ovo" | implementado, testado em Chromium (thermal/admin) |
| Bobina 58/80mm (`thermalReceipt`) | agrupa "+ 2× Ovo" | implementado |
| E-mail de pedido | lista cada unidade ("Ovo, Ovo"), correto porém verboso | agrupamento NÃO feito (fixture legado com nomes iguais; evita regressão) |
| Entregas (`order.created`) | recebe `selectedAddons` expandido → unidades e total corretos | **a confirmar com o repositório Entregas (R241) antes de ligar a flag** |
| Finance/Central/workers | idem | a confirmar |

## Limitações conhecidas
- Produtos com `addonGroups` mantêm o toggle (grupo exige `max ≤ nº de opções`; quantidade por grupo exigiria novo contrato).
- Limite por adicional individual não existe no catálogo; só soma de unidades.

## Testes
`scripts/test-site-addon-quantity-v1.cjs` (9 cenários, POST real da rota com Firestore simulado: flag OFF/ON, preço autoritativo, multiplicação, adulteração, limites, adicional inválido, idempotência, grupos). `scripts/test-site-addon-quantity-browser.cjs` (modal real, 320/360/390/412, flag ON/OFF; reproduz o caso do caderno: Lanche R$ 13,00 + Adicionais R$ 6,97 = R$ 19,97). Adicionados aos workflows Sales Critical e R85. Harnesses legados ajustados apenas para incluir o novo módulo puro.

## Gates do proprietário antes de ativar
1. Confirmar Entregas/Gestor/Finance com `selectedAddons` repetido (homologação cruzada).
2. Definir `DFL_ADDON_QUANTITY_V1=true` (servidor) e depois `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1=true` (cliente) — variáveis de produção: aprovação explícita. Ordem: servidor primeiro.
3. Homologação física de bobina e Gestor. Rollback: desligar as duas flags (pedidos já gravados continuam legíveis).
