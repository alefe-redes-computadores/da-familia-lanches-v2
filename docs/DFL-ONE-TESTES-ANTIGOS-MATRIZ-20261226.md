# Matriz de reconciliação dos 92 testes antigos (26/12/2026)

Mandato "ONE SITE — Guardian | Legacy Test Integrity". "Teste antigo" = arquivo em `scripts/` que não roda no CI.
Conferência feita no código atual da PR 188, em laboratório; nenhum teste foi excluído, pulado ou desligado.

## Resultado

| Situação | Arquivos |
| --- | --- |
| Voltaram a passar (teste atualizado ao contrato vigente; um deles por correção do produto) | 54 |
| Só dependem do ambiente (não são falha do Site) | 2 |
| Continuam falhando: conferem aparência ou estrutura já substituída | 36 |
| **Total** | **92** |

## Falhas funcionais encontradas e corrigidas

- Botão "ver mais" do seletor de bairros com 43 px de toque (mínimo 44): corrigido no produto.
- Um `!important` sobrando na sacola: removido.

Nas demais conferências de funcionamento o comportamento existe no código atual (em vários casos, em arquivo novo).
As que só viviam em testes antigos passaram para `test-site-garantias-historicas.cjs`, que é obrigatório no CI.
Isso é leitura do código e teste automático; não substitui uso em aparelho nem a homologação independente.

## Ambiente

- `test-fin01-bilateral.cjs`: precisa da cópia do Entregas no commit 99b2486; com ela, passou.
- `test-dfl-contingency-premium.cjs`: laboratório de navegador que exige instalação própria; não executado.

## Ainda falhando (não atualizados)

Não foram reescritos. São 154 conferências de textos, nomes de classe, comentários de estilo, posições ou
condições de publicação de versões antigas (por exemplo, exigir o ramo `main`). A categoria é a registrada em
`DFL-ONE-GOVERNANCA-TESTES-AUTORIDADE-20261222.md`. Reescrevê-las ou aposentá-las é pendência aberta.

Correção àquele registro: ele cita `test-admin-history-recentes` como cobertura, e esse arquivo não existe; a cobertura
atual do histórico é `test-admin-history-cursor.cjs` (CI). `test-guardian-xxxviii-orders.cjs`, também citado, passou a rodar no CI.

| Teste | Conferências que falham | Categoria |
| --- | --- | --- |
| `test-admin-v80.cjs` | 2 | Estrutural obsoleto |
| `test-site-r29-premium.cjs` | 2 | Estrutural obsoleto |
| `test-site-r290-premium.cjs` | 16 | Estrutural obsoleto |
| `test-site-r291-print-station.cjs` | 1 | Estrutural obsoleto |
| `test-site-r292-admin-premium.cjs` | 1 | Estrutural obsoleto |
| `test-site-r294-admin-final.cjs` | 4 | Estrutural obsoleto |
| `test-site-r37-admin-design.cjs` | 19 | Estrutural obsoleto |
| `test-site-r77-video-premium.cjs` | 7 | Estrutural obsoleto |
| `test-admin-accept-card-final.mjs` | 1 | Estrutural obsoleto |
| `test-admin-final-responsive-v34-3-r1.mjs` | 5 | Estrutural obsoleto |
| `test-admin-finishing-pass-v33-1.mjs` | 1 | Estrutural obsoleto |
| `test-admin-mobile-feedback-v82-1.mjs` | 5 | Estrutural obsoleto |
| `test-admin-mobile-polish-v34-2.mjs` | 2 | Estrutural obsoleto |
| `test-admin-operational-inspector-v34.mjs` | 3 | Regressão de 22/12 já corrigida; restam conferências de aparência |
| `test-admin-premium-v1.mjs` | 3 | Estrutural obsoleto |
| `test-admin-reference-refactor.mjs` | 2 | Estrutural obsoleto |
| `test-admin-visual-qa-v34-1.mjs` | 10 | Estrutural obsoleto |
| `test-admin-visual-rebuild-v33.mjs` | 13 | Estrutural obsoleto |
| `test-admin-visual-v18.mjs` | 4 | Estrutural obsoleto |
| `test-commercial-ux-final-v1.mjs` | 3 | Estrutural obsoleto |
| `test-site-r59-tracking-card.mjs` | 2 | Estrutural obsoleto |
| `test-site-r64-video-admin.mjs` | 5 | Estrutural obsoleto |
| `test-site-r65-client-tracking.mjs` | 4 | Estrutural obsoleto |
| `test-site-v85-1-r1-management-mobile.mjs` | 4 | Estrutural obsoleto |
| `test-site-v85-1-r10-admin-consolidation.mjs` | 2 | Estrutural obsoleto |
| `test-site-v85-1-r2-admin-mobile.mjs` | 6 | Estrutural obsoleto |
| `test-site-v85-1-r3-discovery.mjs` | 4 | Estrutural obsoleto |
| `test-site-v85-1-r7-operational.mjs` | 2 | Estrutural obsoleto |
| `test-site-v85-1-r7-release-audit.mjs` | 1 | Estrutural obsoleto |
| `test-site-v85-r1-mobile-product.mjs` | 1 | Estrutural obsoleto |
| `test-site-v85-r2-admin-premium.mjs` | 6 | Estrutural obsoleto |
| `test-site-v85-r4-cart-review.mjs` | 4 | Substituída por proteção superior |
| `test-site-v85-r5-release-safe.mjs` | 5 | Substituída por proteção superior |
| `test-site-v85-release-inventory.mjs` | 1 | Substituída por proteção superior |
| `test-site-v86-r4-addon-contract.mjs` | 1 | Substituída por proteção superior |
| `test-site-v86-r5-groups.mjs` | 2 | Estrutural obsoleto |

## BOT e novas entregas (dependências)

Todas as chaves abaixo vêm desligadas por padrão no código. O valor configurado em cada ambiente não foi conferido nesta rodada.

| Chave | Libera | Depende de |
| --- | --- | --- |
| `DFL_REDELIVERY_NOTICES` | avisos de nova entrega | modelos aprovados no robô e eventos do Entregas |
| `DFL_BOT_RECOVERY_ENABLED` | reenvio assistido de avisos | consentimento do cliente, mensageria manual e, na cozinha de marketplace, `DFL_BOT_MARKETPLACE_KITCHEN_ENABLED` |
| `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED` | aviso de Pix confirmado | confirmação real do pagamento e modelo no robô |
| `DFL_BOT_PIX_SYNC_ENABLED` | levar a confirmação do Pix ao Entregas | contrato com o Entregas |
| `DFL_BOT_PIX_COPIED_ENABLED` | evento de chave copiada (não é pagamento) | modelo no robô |
| `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` | levar o aceite do pedido | contrato com o Entregas |
| `DFL_BOT_DELIVERY_FAILED_ENABLED` | aviso de entrega não concluída | evento do Entregas e modelo no robô |
| `DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED` | aviso de retirada concluída | modelo próprio de retirada |

Contratos: `DFL-ONE-MENSAGERIA-360-CONTRATO-20261225.md` e `DFL-ONE-RETENTATIVAS-HERANCA-20261224.md`. Nada foi ligado nem disparado.
