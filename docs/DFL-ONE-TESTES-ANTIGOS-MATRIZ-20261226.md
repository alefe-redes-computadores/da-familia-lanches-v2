# Matriz de reconciliação dos 92 testes antigos (26/12/2026)

Mandato "ONE SITE — Guardian | Legacy Test Integrity". "Teste antigo" = arquivo em `scripts/` que não roda no CI.
Conferência feita no código atual da PR 188, em laboratório.

## Resultado (atualizado em 26/12/2026, mandato "Absolute Terminal Consolidation")

| Situação | Arquivos |
| --- | --- |
| Atualizados na primeira rodada (inclui um corrigido pelo produto) | 54 |
| Atualizados nesta rodada ao contrato vigente (154 conferências que falhavam) | 36 |
| Dependiam de ambiente: executados e aprovados | 2 |
| **Total aprovado** | **92** |

Nenhum arquivo foi apagado, pulado ou desligado. Os 36 passaram a ser obrigatórios no CI
(`site-sales-protection.yml`, passo "testes históricos reconciliados").

Ambiente: `test-fin01-bilateral.cjs` passou com o Entregas no commit fixado 99b2486 (também roda no
`bot-sync-360-lab`); `test-dfl-contingency-premium.cjs` passou em 360, 390, 430 e 1024 px.

## Equivalência: o que cada tipo de conferência antiga virou

A troca linha a linha está no histórico do commit desta reconciliação (`git log -p -- scripts`).

| Conferência antiga | Conferência atual |
| --- | --- |
| Comentário de versão dentro do CSS (ex.: "V34.1 — VISUAL QA") | a regra que o bloco entregava: responsivo, toque de 44–48 px, sem `!important`, seletores vigentes |
| Regra com `!important` (abas, fretes, endereço) | a mesma regra sem remendo |
| Teste registrado no workflow antigo do Android | registrado no workflow obrigatório do Site |
| Texto ou componente que mudou de arquivo | o mesmo comportamento no arquivo atual |
| Painel antigo de ofertas do assistente | conversa do Bão: catálogo confirmado, aviso de alergia, WhatsApp não confirma pedido, foco e Escape |
| Arredondar para cima o total enviado ao Entregas | total exato (é o que a versão publicada já faz; o arredondamento não existe na `main`) |
| Limite de 100 na fila do Admin | fila limitada aos status ativos (o limite não existe nem na `main`) |
| Travas de um envio específico (commit V84, ramo `main`, 17 arquivos) | todo PR para `main` roda o workflow obrigatório |
| Janela com quaisquer elementos fixos ou escondidos | só os três fixos aprovados e só a barra de rolagem escondida (mais rígido) |
| Conta de revisão da sacola extraída do componente | a função real de `src/lib`, executada com os mesmos casos |

Limite: várias dessas conferências leem o código. Aparência e geometria se comprovam no laboratório de telas e em aparelho.

| Arquivo | Conferências que falhavam |
| --- | --- |
| `test-admin-v80.cjs` | 2 |
| `test-site-r29-premium.cjs` | 2 |
| `test-site-r290-premium.cjs` | 16 |
| `test-site-r291-print-station.cjs` | 1 |
| `test-site-r292-admin-premium.cjs` | 1 |
| `test-site-r294-admin-final.cjs` | 4 |
| `test-site-r37-admin-design.cjs` | 19 |
| `test-site-r77-video-premium.cjs` | 7 |
| `test-admin-accept-card-final.mjs` | 1 |
| `test-admin-final-responsive-v34-3-r1.mjs` | 5 |
| `test-admin-finishing-pass-v33-1.mjs` | 1 |
| `test-admin-mobile-feedback-v82-1.mjs` | 5 |
| `test-admin-mobile-polish-v34-2.mjs` | 2 |
| `test-admin-operational-inspector-v34.mjs` | 3 |
| `test-admin-premium-v1.mjs` | 3 |
| `test-admin-reference-refactor.mjs` | 2 |
| `test-admin-visual-qa-v34-1.mjs` | 10 |
| `test-admin-visual-rebuild-v33.mjs` | 13 |
| `test-admin-visual-v18.mjs` | 4 |
| `test-commercial-ux-final-v1.mjs` | 3 |
| `test-site-r59-tracking-card.mjs` | 2 |
| `test-site-r64-video-admin.mjs` | 5 |
| `test-site-r65-client-tracking.mjs` | 4 |
| `test-site-v85-1-r1-management-mobile.mjs` | 4 |
| `test-site-v85-1-r10-admin-consolidation.mjs` | 2 |
| `test-site-v85-1-r2-admin-mobile.mjs` | 6 |
| `test-site-v85-1-r3-discovery.mjs` | 4 |
| `test-site-v85-1-r7-operational.mjs` | 2 |
| `test-site-v85-1-r7-release-audit.mjs` | 1 |
| `test-site-v85-r1-mobile-product.mjs` | 1 |
| `test-site-v85-r2-admin-premium.mjs` | 6 |
| `test-site-v85-r4-cart-review.mjs` | 4 |
| `test-site-v85-r5-release-safe.mjs` | 5 |
| `test-site-v85-release-inventory.mjs` | 1 |
| `test-site-v86-r4-addon-contract.mjs` | 1 |
| `test-site-v86-r5-groups.mjs` | 2 |

Correção ao registro de 22/12: `test-admin-history-recentes` não existe; a cobertura do histórico é `test-admin-history-cursor.cjs`.

## BOT e novas entregas (dependências)

Todas as chaves abaixo vêm desligadas por padrão no código.

Configuração por ambiente, conferida em 26/12/2026 só pelos nomes (nenhum valor foi lido):
- **HML do Site:** nenhuma chave `DFL_BOT_*`, `DFL_MESSAGING_*`, `DFL_MANUAL_*` ou `DFL_REDELIVERY_NOTICES`. Nada envia. Existem os acessos ao Entregas de homologação.
- **Produção:** existem `DFL_BOT_ACCEPTANCE_SYNC`, `_MARKETPLACE_KITCHEN`, `_PIX_CONFIRMATION_V2`, `_PIX_COPIED`, `_PIX_SYNC`, `_RECOVERY`, `_SITE_PICKUP_COMPLETION` e a mensageria já em uso; se estão ligadas não foi conferido. Não existem `DFL_REDELIVERY_NOTICES` nem `DFL_BOT_DELIVERY_FAILED_ENABLED`: esses avisos estão desligados.

| Chave | Libera | Depende de |
| --- | --- | --- |
| `DFL_REDELIVERY_NOTICES` | avisos de nova entrega | publicar o robô candidato e a trava (`docs/integration/redelivery-bot/LEIA-ME.md`) |
| `DFL_BOT_RECOVERY_ENABLED` | reenvio assistido de avisos | consentimento do cliente, mensageria manual e, na cozinha de marketplace, `DFL_BOT_MARKETPLACE_KITCHEN_ENABLED` |
| `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED` | aviso de Pix confirmado | confirmação real do pagamento e modelo no robô |
| `DFL_BOT_PIX_SYNC_ENABLED` | levar a confirmação do Pix ao Entregas | contrato com o Entregas |
| `DFL_BOT_PIX_COPIED_ENABLED` | evento de chave copiada (não é pagamento) | modelo no robô |
| `DFL_BOT_ACCEPTANCE_SYNC_ENABLED` | levar o aceite do pedido | contrato com o Entregas |
| `DFL_BOT_DELIVERY_FAILED_ENABLED` | aviso de entrega não concluída | evento do Entregas e modelo no robô |
| `DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED` | aviso de retirada concluída | modelo próprio de retirada |

Contratos: `DFL-ONE-MENSAGERIA-360-CONTRATO-20261225.md` e `DFL-ONE-RETENTATIVAS-HERANCA-20261224.md`. Nada foi ligado nem disparado.

### Situação das determinações de integração
| Frente | Estado |
| --- | --- |
| Retentativa: avisos com os seis textos aprovados | implementado, desligado e não publicado; laboratório com envio simulado, 12 cenários (`scripts/lab-site-redelivery-bot.cjs`) |
| Resposta do cliente, recusa, taxa e aceite | implementado; falta o ensaio com as duas HML publicadas |
| Idempotência e identidade | coberto no laboratório (repetição, duas tentativas, valor alterado, dois robôs) |
| Confirmação remota | o robô registra só o aceite do provedor; entregue e lido não são registrados |
| Combinado com o cliente | lado do Site pronto; o cartão do Entregas (código da PR 33) mostra o horário como "não confirmado"; falta o ensaio publicado |
| Desistência e encerramento sem entregar | sem evento no contrato: sem aviso automático |
