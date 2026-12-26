# Estados de comunicação: enviada, entregue e lida — candidata, desligada e não publicada (26/12/2026)

## O que é comprovável
| Estado na tela | Prova | Existe hoje |
| --- | --- | --- |
| Enfileirada | linha `pending` na fila | sim |
| Aceita pelo serviço | o envio devolveu o identificador (`key.id`) | sim |
| Enviada | `messages.update` com `SERVER_ACK` | não: falta publicar o recibo |
| Entregue | `messages.update` com `DELIVERY_ACK` | não: idem |
| Lida | `messages.update` com `READ` | não: idem, e só se o cliente usa confirmação de leitura |
| Falha de comunicação | fila `failed`/`dead_letter` ou `ERROR` do provedor | sim (o `ERROR` depende do recibo) |

Contrato conferido no código público do provedor (Evolution API, ramo principal, 2.4.0): o evento traz `keyId`, `fromMe` e `status`.
**Não conferido:** a versão instalada na instância comercial, se o webhook dela pode ser ligado sem substituir outro já em uso, e nenhum recibo real foi observado.

## Arquivos
- `receipts.ts.txt`: função nova `dfl-messaging-receipts`. Não toca no `whatsapp-webhook` (robô financeiro).
- `receipts.PROPOSAL.sql`: duas colunas na trava de envio e uma função que só avança o estado.
- `audit.ts.txt`: `dfl-messaging-audit` devolvendo o recibo (campo opcional; a tela atual já aceita com ou sem ele).

## Para ligar (somente com autorização)
1. Conferir a versão e o webhook atual da instância comercial.
2. Aplicar a SQL; publicar a função de recibos e a auditoria.
3. Na instância comercial, assinar `MESSAGES_UPDATE` para a função, com o cabeçalho `x-dfl-receipt-token`.
4. No robô: `DFL_BOT_RECEIPT_WEBHOOK_TOKEN` e `DFL_BOT_RECEIPTS_ENABLED=true`.
5. Canário no número do dono.

Recibo que chegue antes de o envio ser registrado é ignorado; os recibos seguintes completam o estado.
Para desligar: retirar o webhook ou `DFL_BOT_RECEIPTS_ENABLED`. Nada disso envia mensagem.

## Laboratórios
`scripts/test-site-mensagens-estados.cjs` (sem rede) e `scripts/lab-site-delivery-receipts.cjs` (PostgreSQL descartável, job `postgres-fence`).
