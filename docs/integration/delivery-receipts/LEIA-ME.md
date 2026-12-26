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

## Capacidade do serviço (investigado em 26/12/2026, sem envio e sem alteração)
- A instância comercial `dfl-clientes` já usa o webhook, apontado para `dfl-platforms-autoreply` (`MESSAGES_UPSERT` e `SEND_MESSAGE`);
  os registros mostram a função respondendo com sucesso nas últimas 24 h.
- O provedor guarda **um** webhook por instância e `/webhook/set` substitui tudo. Assinar recibos numa função separada derrubaria a
  resposta automática: a primeira versão desta candidata foi descartada por isso.
- A função publicada (v14) difere da cópia do repositório em uma linha: o link do site ainda é o `vercel.app`. Publicar a candidata
  também passa a enviar o endereço `.com.br`.

## Arquivos
- `platforms-autoreply.ts.txt`: a resposta automática atual mais o registro dos recibos. Desligado, ignora `messages.update`
  como hoje. Ligado, acrescenta `MESSAGES_UPDATE` somente ao webhook que já é o dela, mantendo endereço, segredo e eventos.
  Não toca no `whatsapp-webhook` (robô financeiro).
- `receipts.PROPOSAL.sql`: duas colunas na trava de envio e uma função que só avança o estado.
- `audit.ts.txt`: `dfl-messaging-audit` devolvendo o recibo (campo opcional; a tela atual já aceita com ou sem ele).

## Para ligar (somente com autorização)
1. Aplicar a SQL; publicar a resposta automática e a auditoria.
2. `DFL_BOT_RECEIPTS_ENABLED=true`. O preparo que o Site já chama acrescenta o evento ao webhook e confere o resultado.
3. Canário no número do dono: enviada, entregue e lida.

Cada atualização de mensagem passa a chamar a função (mais chamadas no Supabase). Recibo que chegue antes de o envio ser
registrado é ignorado; os seguintes completam o estado. Para desligar: `DFL_BOT_RECEIPTS_ENABLED=false`. Nada disso envia mensagem.

## Laboratórios
`scripts/test-site-mensagens-estados.cjs` (sem rede) e `scripts/lab-site-delivery-receipts.cjs` (PostgreSQL descartável, job `postgres-fence`).
