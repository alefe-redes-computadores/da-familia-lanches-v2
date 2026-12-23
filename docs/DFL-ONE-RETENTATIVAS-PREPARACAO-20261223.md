# Retentativas de entrega — preparação (23/12/2026)

Somente preparação, feita durante a homologação do Muse. Nenhum código de produto alterado. A implementação depende da reconciliação dos pareceres pelo Guardian.
Base conferida: Site `claude/dazzling-brown-nhjuyu` (8077f4a) e Entregas `claude/epic-fermat-is4y8s`.

## O que já existe (reaproveitar, não recriar)
| Capacidade | Onde | Autoridade |
|---|---|---|
| Registro da tentativa (motivo, nota, rota, motoboy, visita confirmada; até 50) | Entregas `lib/delivery-attempts.ts`, `deliveries.delivery_attempts` | Entregas |
| Voltou para a loja | `lib/operation/return-to-store.ts`, `return_to_store`, tela `entregas/retornos` | Entregas |
| Nova visita física no mesmo destino | `redelivery_visits` | Entregas |
| Remuneração do motoboy, sem duplicar (`return-pay:{entrega}:{tentativa}`) | `motoboy-redelivery-policy/authorization` | Entregas |
| Envio de próxima parada ignora quem voltou | `manualNextStopPolicy`, `manualFirstStopPolicy` | Entregas |
| Acompanhamento do Entregas mostra intercorrência | `lib/tracking/gate1/core.ts` | Entregas |
| Receber `delivery.failed` e mostrar "A entrega precisa de atenção" (já na produção) | Site `reversePersistence`, `deliveryTracking` | Site |
| Correção de contato nos dois sentidos | `order.contact_corrected`, `delivery.contact_correction_requested` | ambos |

A branch GPT (`engineering/one-absolute-intelligence-gold`, nos dois repositórios) não traz engenharia própria de retentativas.

## Defeito confirmado em laboratório
1. Nenhum produtor emite `delivery.failed` (`failedReason` é sempre `null`).
2. `reverseReconciler` não consulta `return_to_store`: o pedido devolvido à loja continua pendente na rota.
3. Efeito: com o devolvido como primeira parada pendente, o payload sai com `stopsAhead=0` e o Site mostra "Prepare-se para receber seu pedido". Os seguintes contam essa parada à frente. O acompanhamento do Entregas, para o mesmo pedido, mostra intercorrência: as duas telas se contradizem.

Reprodução: `groupReverseRouteStops` + `eventTypes` com rota iniciada, A (com `return_to_store`) e B; A sai como `out_for_delivery` com 0 paradas antes, B com 1. No Site, `deliveryTrackingPresentation` com esses dados dá `isNext: true`; com `delivery.failed`, dá "precisa de atenção".

## Contrato proposto (a combinar com o Entregas)
- **Identidade:** `attempt_id` é a chave do evento (`delivery.failed` uma vez por tentativa). Pedido, visita, tentativa e rota continuam separados.
- **Estados:** tentativa frustrada não muda o estado comercial do pedido. Devolvido não recebe posição nem próxima parada e não conta à frente dos outros (inclusive na autoridade de posição).
- **Retomada:** nova rota já gera novo `out_for_delivery` (identidade inclui rota e saída). Na **mesma rota** não há sinal de retomada e o Site ficaria em "precisa de atenção" até a conclusão; a identidade da retomada precisa incluir a visita. Atenção: o Site recusa o avanço comercial por saída quando o último evento foi `delivery.failed`.
- **Comunicação:** nova rota pode gerar outra mensagem "saiu para entrega"; confirmar se é desejado. Nenhuma mensagem de falha sem decisão do dono.
- **Concorrência e idempotência:** reaproveitar recibo de entrada, impressão digital do evento e relógio por evento já existentes; duplo toque não cria segunda tentativa nem segundo pagamento.
- **Recuperação:** o reconciliador reemite a partir do registro da tentativa; sem fila nova.
- **Pagamentos:** pagamento original preservado. Remuneração do motoboy é independente de cobrança ao cliente. Não existe contrato de cobrança adicional.
- **Sem contrato hoje:** cliente pedir nova tentativa ou enviar localização pelo acompanhamento; nova taxa; validade, reenvio e revogação do link no Site.

## Ordem sugerida
1. Correção do defeito, só no Entregas (o Site já entende o evento; publicar e reverter sem depender do Site).
2. Retomada na mesma rota e texto do Site para a nova saída.
3. Tentativa guiada no Entregas (L03), com cobrança e remuneração separadas na prévia.
4. Pedido de nova tentativa pelo cliente: novo evento Site → Entregas. Entregas publica primeiro; o Site só mostra a ação quando o Entregas declarar a capacidade (mesmo padrão do "Revisar itens").
5. Cobrança adicional, somente se o dono decidir.

## Decisões do dono
1. Nova tentativa é cobrada do cliente? Quando, quanto e como se paga?
2. O cliente pode pedir nova tentativa pelo link, até quando, e a loja precisa aceitar?
3. O cliente recebe mensagem quando a entrega não é concluída?
4. Depois de quantas tentativas ou de quanto tempo o pedido é encerrado, e o que acontece com o valor pago?
