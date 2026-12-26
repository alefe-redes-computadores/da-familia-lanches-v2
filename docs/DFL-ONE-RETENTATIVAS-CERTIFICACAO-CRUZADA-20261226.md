# Retentativas e mensagens: certificação cruzada Site × Entregas × BOT (26/12/2026)

Entregas certificado: `520124e9` (branch `claude/epic-fermat-is4y8s`, só leitura). A HML do Entregas ainda serve `f06c706e`
(informado pela sessão do Entregas: a Vercel recusou publicar por limite diário). Nada foi publicado em produção e nenhum disparo real foi ligado.

## D01–D05 (decisões do dono de 23/12/2026)
| Decisão | Situação | Evidência |
| --- | --- | --- |
| D01 grátis por padrão; taxa caso a caso com aceite | implementado, aguarda homologação | `lab-site-entregas-bot.cjs` (proposta, sem saída antes do aceite, valor divergente recusado, total preservado); `test-redelivery-request.cjs` (Entregas) |
| D02 cliente pede pelo acompanhamento; loja confirma | implementado, aguarda homologação | mesmo ensaio (pedido, recado, recusa); `test-site-redelivery.cjs` |
| D03 mensagens automáticas só após homologação | preparado e desligado | robô candidato em `integration/redelivery-bot/`; ensaios `lab-site-redelivery-bot.cjs` e integrado |
| Retorno financeiro da taxa | implementado, aguarda homologação | ensaio: conclusão não marca taxa como paga; só o recebimento registrado no Entregas; uma confirmação no Site e uma mensagem |
| D04 encerramento humano com reembolso registrado | implementado no Entregas; o Site não encerra pedido sozinho | `test-redelivery-closure.cjs` (Entregas, rodado nesta certificação) |
| D05 link: até 30 dias, 48 h só consulta, revogação | implementado, desligado; **defeito corrigido nesta rodada** | `test-d05-reusable-link.cjs` (Entregas); `test-site-r25-p9-handoff.cjs` |

Defeito do D05: o Entregas emite o link reutilizável com 30 dias, e o Site recusava validade acima de 9 dias. O Site passa a aceitar até
30 dias (31 continua recusado). O teste que exigia recusar 30 dias contrariava a decisão e foi atualizado.

Fora do contrato atual: não há evento para o cliente desistir nem para encerramento sem entrega; por isso não há mensagem para eles.

## Estados de comunicação
Ver `integration/delivery-receipts/LEIA-ME.md`. Hoje só há prova de enfileirada, aceita pelo serviço e falha.
Enviada, entregue e lida dependem de publicar o recebimento de recibos (preparado, desligado).

## Ensaio integrado (12 cenários)
`node scripts/lab-site-entregas-bot.cjs <cópia do Entregas>` com PostgreSQL local; job `postgres-fence`.
Cobre solicitação, proposta, aceite, recusa, segunda saída, conclusão, pagamento da taxa, repetição, concorrência, rede fora do ar,
falha do provedor e recibo. Real: regras e gravações do Site, módulos do Entregas, robô candidato e SQL das travas.
Simulado: Firestore (memória), ações do operador de devolução e nova saída, WhatsApp e a publicação nas duas HML.
Não substitui a homologação física.

## Isolamento do link
`scripts/lab-site-link-isolation.cjs` (código real do Entregas): outra loja não abre, não consulta e não revoga; a sessão enxerga só o
próprio pedido; revogar um pedido não afeta o outro.

## 36 arquivos de teste reconciliados
Rodaram no passo "testes históricos reconciliados" do check obrigatório nos SHA b5bbea2 e e127a8b (36 de 36, sem falha). Os dois que dependem de ambiente:
`test-fin01-bilateral.cjs` (job `handler-regression`, com cópia do Entregas) e `test-dfl-contingency-premium.cjs` (job `independent-package`).
