# Mensageria 360 — contrato Site × Entregas × robô (MSG01–MSG06, CP09)

Para o Guardian. Conferido em 25/12/2026 no código do Site desta branch e nas funções publicadas `dfl-messaging-ingest` v78 e `dfl-messaging-worker` v97 (somente leitura). Nada foi alterado no robô nem no Entregas. Sem envio real.

## Autoridades
- Site: pedido, pagamento, campanhas e texto sazonal.
- Entregas: logística (rota, saída, parada, conclusão, falha, retentativa).
- Robô: compõe e envia a mensagem oficial.

## Caminho do aviso
1. O Site grava a intenção em `integration_notification_intents` (checkout, atualização de pedido e eventos vindos do Entregas).
2. O Site envia ao `ingest`: `source, source_event_id, event_type, order_id, customer_phone, customer_name, payload`.
3. O `ingest` guarda o `payload` inteiro na fila `dfl_messaging_outbox`.
4. O `worker` confere situação/autorização, monta o texto e envia.

Pedidos lançados à mão no Entregas vão direto do Entregas ao `ingest` (`source: manual`, `order_id: entregas:dfl-…`), sem passar pelo Site.

## Eventos existentes

| Evento | Quem gera | Robô v97 escreve mensagem | Momento da campanha |
|---|---|---|---|
| `order.created` | Site (checkout) | sim (recibo) | Pedido recebido |
| `order.pix_copied` | Site | sim | nenhum |
| `order.payment_confirmed` | Site | sim | nenhum (não é "pedido confirmado") |
| `order.production` | Site / Entregas (cozinha) | sim | Em preparação |
| `order.ready` | Site / Entregas | sim | Pronto |
| `order.pickup_completed` | Site (com chave) / manual | sim | Pedido concluído |
| `delivery.started` | Entregas | sim | Saiu para entrega |
| `delivery.next_stop` | Entregas | sim | Saiu para entrega, só quando é a própria saída |
| `delivery.position_changed` | Entregas | não (vazio de propósito) | nenhum |
| `delivery.completed` | Entregas | sim | Pedido concluído |
| `delivery.failed` | Entregas | sim (ocorrência) | nenhum |
| `order.cancelled` | Site | sim | nenhum, de propósito |

"Pedido confirmado" não tem evento próprio: não foi criado.

## Retentativa de entrega (D01–D05)

**Atualização de 26/12/2026:** textos aprovados pelo dono e robô candidato pronto, **desligado e não publicado**, em `docs/integration/redelivery-bot/LEIA-ME.md` (ordem para ligar e laboratório `scripts/lab-site-redelivery-bot.cjs`). Onde esta seção diz que não há modelo de mensagem, ou descreve dependências do robô para a retentativa, vale o LEIA-ME.
Pedido de nova tentativa, taxa, aceite e nova saída já existem no Site e no Entregas como estados do acompanhamento (`delivery.redelivery_decided`, `delivery.redelivery_fee_settled`). **Não há modelo de mensagem no robô** para: solicitação recebida, taxa informada, aceite e nova saída. A decisão do dono (23/12) é automático só depois de homologação independente; até lá, envio manual. Criar esses modelos é trabalho no robô e precisa dos textos aprovados.

### Proposta de contrato para o robô (nada ativado)
Os estados saem de `src/lib/redelivery.ts` (mesma autoridade das telas). Nenhuma regra nova de cobrança.

| Momento | Evento existente | Dados para a mensagem | Condição | Chave (uma por) |
|---|---|---|---|---|
| Entrega não deu certo | `delivery.failed` (já tem modelo) | ocorrência | como hoje | evento e pedido |
| Solicitação recebida | `order.redelivery_requested` (Site) | pedido | sem prometer nova saída | pedido e versão |
| Taxa informada | `delivery.redelivery_decided` com `adjusted` | taxa em centavos | dizer que só sai se o cliente aceitar; link de "Meus pedidos" | pedido e versão |
| Confirmada sem taxa | `delivery.redelivery_decided` sem taxa | pedido | não informar horário | pedido e versão |
| Recusada | `delivery.redelivery_decided` com `declined` | pedido | orientar falar com a loja | pedido e versão |
| Aceite registrado | `order.redelivery_fee_accepted` (Site) | taxa | "aceita" não é "paga" | pedido e versão |
| Taxa paga | `delivery.redelivery_fee_settled` (Entregas) | taxa | somente após o evento de baixa | pedido e versão |

Nova saída continua sendo `delivery.started`. Os textos precisam da aprovação do dono; envio automático só depois de homologação independente; no Site a intenção de mensagem está **preparada e desligada** (`DFL_REDELIVERY_NOTICES=1` liga; ver "Lado do Site").

## Campo sazonal (novo, opcional)
```json
"campaign_message": { "campaign_id": "natal-…", "version": 3, "moment": "received", "text": "…" }
```
- Só existe com campanha ativa no período (America/Sao_Paulo, data e hora) e mensagem daquele momento ligada.
- Variáveis `{nome}` (primeiro nome) e `{pedido}` já preenchidas; sem `<` `>`; até 280 caracteres.
- Fixado na criação do aviso. Retentativa repete o mesmo texto; editar ou encerrar a campanha não muda avisos já criados.
- Não cria aviso, não muda deduplicação, preferência ou consentimento.
- Reenvio manual de recuperação (`site_recovery_v1`, `bot_recovery_v1`) sai sem o campo.
- Pedido manual do Entregas sai sem o campo (ver dependência 3).

## Deduplicação e retentativas técnicas (existentes)
- Uma mensagem por evento e pedido (`msg-v2__<evento>__<pedido>`); duplicata devolve sucesso sem reenviar.
- Site: até 6 tentativas de entregar ao `ingest`. Robô: até 5 envios, espera de `min(60, 2^n)` minutos, depois `dead_letter`.
- Produção e pronto: avisos iguais ao mesmo telefone em 60 s são agrupados pelo Site.

## Lado do Site (preparado em 26/12, nada ativado)
- Retentativa: `src/lib/redeliveryNotice.ts` + `integration/server/redeliveryNotices.ts`. Uma intenção por momento, pedido e versão, na mesma transação da mudança; o `payload.redelivery_notice` leva `{moment, version, attempt_id, fee_cents}`. Aviso de versão antiga não sai. Desligado enquanto `DFL_REDELIVERY_NOTICES` não for `1`.
- Sazonal: `campaign_message` já é gravado nos avisos (campo opcional).
- Recuperação de avisos: reenvio manual `site_recovery_v1` já existe no Painel e não mudou.

## Dependências do robô antes de ligar
1. Modelos para os seis momentos de retentativa e textos aprovados pelo dono.
2. O `ingest` precisa aceitar `order.redelivery_requested`, `order.redelivery_fee_accepted`, `delivery.redelivery_decided` e `delivery.redelivery_fee_settled` (não conferido nas funções publicadas).
3. Acrescentar `campaign_message.text` (item 1 abaixo).
4. Laboratório com envio simulado e canário autorizado (ver critérios).

## O que falta implementar
1. **Robô (worker):** depois de montar o texto, acrescentar ao fim `payload.campaign_message.text` quando for string de até 280 caracteres. Não alterar valores, número, pagamento ou instruções; ignorar quando ausente; não acrescentar em cancelamento, falha ou Pix.
2. **Robô:** modelos das etapas de retentativa, com textos aprovados pelo dono.
3. **Entregas (opcional):** para pedidos manuais receberem a mensagem sazonal, o Entregas precisa consultar o texto vigente no Site. Não há essa consulta hoje.

## Critérios de certificação
- Laboratório do robô com envio simulado: texto presente uma vez, ausente sem o campo, idêntico na retentativa.
- Duplicata não reenvia; cancelamento, falha e Pix não recebem texto sazonal.
- Campanha expirada: aviso novo sem o campo; aviso já criado mantém o texto.
- Canário no número do dono antes de qualquer cliente, com autorização expressa.

## Não verificado
- Se a atualização de dados feita pelo robô antes do envio preserva o campo em todos os tipos (conferir no laboratório do robô).
- Ensaio integrado Site → robô com o campo.
