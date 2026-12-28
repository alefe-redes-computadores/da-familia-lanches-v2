# Retentativa (D03): mensagens automáticas — candidata, desligada e não publicada (26/12/2026)

Nada aqui foi aplicado no Supabase nem ligado em Site ou Entregas. Publicar e ligar dependem de autorização específica do dono.

## O que mudou em relação ao robô em produção

| Arquivo | Base (conferida em 26/12/2026) | Mudança |
| --- | --- | --- |
| `ingest.ts.txt` | `dfl-messaging-ingest` v78 (`baseline/`) | Aceita as quatro etapas; identidade por momento, tentativa, versão e valor; saída nova não é descartada como repetição |
| `worker.ts.txt` | `dfl-messaging-worker` v97 (`baseline/`) | Seis textos aprovados; obsolescência, cancelamento e conclusão; envia o aviso à autoridade do Site |
| `reserve-redelivery.PROPOSAL.sql` | `dfl_bot_reserve_send_v1(uuid,text)` em produção | Trava por tentativa; sem `redelivery_scope` o comportamento é o mesmo |

No Site: autoridade em `src/lib/redeliveryNotice.ts`, conferida no handoff e em `messaging-recipient-check`.

## Defeitos encontrados antes de ligar

1. O robô recusava as quatro etapas (tipo de evento desconhecido).
2. A segunda saída e a segunda devolução do mesmo pedido seriam descartadas como repetidas.
3. A versão reinicia a cada tentativa: os avisos de uma segunda devolução sobrescreveriam os da primeira.
4. "Vamos conferir" podia sair depois da decisão; o recibo da taxa era suprimido após a entrega.
5. Proposta com valor novo na mesma versão não gerava aviso.

Também acrescenta `payload.campaign_message.text` (campanha sazonal do Site) ao fim do aviso, sem substituir dado operacional; ausente, nada muda.

## Laboratório

`scripts/lab-site-redelivery-bot.cjs` (PostgreSQL descartável em 127.0.0.1, provedor simulado, 13 cenários). Também roda no job `postgres-fence` do `bot-sync-360-lab`.
Não cobre: a publicação nas funções do Supabase, a Evolution real, o aparelho do cliente.

## Ordem para ligar (somente com autorização)

1. Publicar o Site com este código (com tudo desligado nada muda).
2. Aplicar a SQL (compatível com o robô atual).
3. Publicar `worker`, depois `ingest`.
4. Ligar `DFL_BOT_REDELIVERY_ENABLED=true` no robô; no Site, incluir as quatro etapas em `DFL_MESSAGING_R11_APPROVED_EVENTS` e só então `DFL_REDELIVERY_NOTICES=1`.
5. Canário com o número do dono antes de clientes.

Para desligar: `DFL_REDELIVERY_NOTICES` vazio e `DFL_BOT_REDELIVERY_ENABLED` diferente de `true`. Não apagar a trava nem os recibos.

Para desfazer a SQL: `reserve-redelivery.ROLLBACK.sql` (cópia da função em produção, lida em 28/12/2026 pelo executor do Entregas).

## Situações de uma mensagem

Na fila (`pending`/`processing`), aceita pelo provedor (`sent`), incerta ou recusada. **Entregue e lida não são registradas** pelo robô: aceite do provedor não é entrega.

## Sem evento no contrato

Desistência do cliente e encerramento sem entregar não geram aviso automático. Saída e conclusão usam as mensagens de entrega já existentes. Pedido manual do Entregas não usa estes textos (não há "Meus pedidos").
