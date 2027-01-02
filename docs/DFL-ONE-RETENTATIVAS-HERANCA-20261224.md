# Patrimônio das retentativas (81 capturas de 21/12) × código atual — 24/12/2026

Base: Site nesta branch; Entregas `claude/epic-fermat-is4y8s` a41f7c72 (só leitura). Para o Entregas a coluna vem de **busca no código**, sem telas conferidas: "não achei" não prova ausência. Dados das capturas são fictícios.

## Site
| Ref. | Tema | Estado |
|---|---|---|
| OI16/OI21, imagens 13, 21 | Pedir nova tentativa com recado, referência, localização opcional e endereço visível | implementado; aguarda certificação |
| OI22, 51–53 | Estados no acompanhamento (precisamos de ajuda, solicitação recebida, a caminho de novo) | implementado em "Meus pedidos" (conta e convidado) |
| OI22 | Mesmo pedido de nova tentativa pelo **link público** | **parcial**: lado do Site implementado e desligado (`DFL_SITE_TRACKING_REDELIVERY_ENABLED`); falta o Entregas expor `redelivery-scope` e o ensaio hospedado |
| OI30, 59–60 | Taxa: original, nova taxa, total se aceitar/atualizado | implementado; aguarda certificação |
| OI30, 61 | Estado "taxa paga" | lado do Site implementado (`delivery.redelivery_fee_settled`); aguarda o Entregas enviar e o ensaio nas duas HML |
| 52–53 (retorno) | Voltando para a rua: taxa a pagar na entrega ou sem cobrança adicional | implementado; aguarda certificação |
| 33, notificações ao cliente | Aviso no aparelho quando a loja decide a nova tentativa | implementado (pedido do próprio cliente, por pedido; mesma chave de ativação do aviso de entrega, hoje desligada; só funciona no domínio oficial, sem validação em aparelho) |
| OI25/26, 55–56 | Mesmo endereço com escrita diferente não duplica | já existia no fechamento do pedido |
| OI27, 57 | Unificar endereços repetidos já salvos | implementado (só com o toque do cliente) |
| OI29, 58 | Escolher endereço salvo | já existia; "localização já confirmada" ausente (não vem do Entregas) |
| Reaproveitamento autorizado | Guardar a referência informada no endereço salvo | implementado (marcação opcional) |
| D02, contrato | Remoção explícita; o que o cliente nunca preencheu não é enviado | implementado; conferido contra a regra do Entregas em a57fe962, a41f7c72 e 8fa54886 |

## Entregas (para o executor do Entregas)
| Ref. | Tema | Achado por busca |
|---|---|---|
| OI02/04, 14, 16–19 | Pedido do cliente: confirmar, recusar, taxa | existe (`RedeliveryRequestPanel`) |
| 16–19 | "Definir posteriormente"; remuneração do motoboy à vista no painel | não aparece no painel |
| OI06/OI07, 24–25 | Localização enviada propagada ao cartão, navegação, rota e mensagem | achei só o link "Ver o ponto enviado" no painel; propagação não encontrada |
| OI07 (histórico), 28 | Histórico unificado das tentativas na entrega | não confirmado |
| OI06 (card), 29 | Cartão adaptado à nova tentativa | não confirmado |
| OI08, 33 | Central "Para resolver" agrupando atualizações | não achei |
| OI09–OI11, 34–36 | Copiar só o que mudou na rota; aviso de rota desatualizada | não achei |
| OI12, 37 | Realocar entrega entre motoboys com aviso aos dois | não confirmado |
| OI13, 38 | Conhecimento do endereço reaproveitado e medido | não confirmado |
| OI16/17, 40–45 | Com GPS / referência / só contato na tela e nas mensagens | não achei |
| OI18, 46–48 | Registrar à mão o que veio por ligação ou WhatsApp | não achei |
| OI19/20, 49–50 | Vincular atualização ao pedido certo quando há dois | não achei (entrada automática é do BOT) |
| 20 | Copiar, reenviar, gerar e revogar link | telas de acompanhamento/revogação existem; não conferidas |
| OI25–OI43, 55–73 | Identidade de endereço, duplicados, estoque sem baixa repetida | existem peças (`customer-duplicates`, `address-quality`, `stock-beverage-auto`); não conferidas item a item |
| 81 | Divisão do BOT | respeitada: envio automático de rotas, entregas e acertos continua evolução futura |

**Atualização do mesmo dia (informado pelo executor do Entregas, a57fe962; não conferido por mim em tela):** propagação do ponto e da referência, registro manual com localização/referência/contato e histórico já atendidos lá. Continuam abertos: copiar só o que mudou na rota, salvar destino no cadastro, vincular quando há dois pedidos e "Para resolver".

## Link público: contrato e proteção (24/12)
- Site → Entregas (assinado como o `status`): `POST /api/integration/tracking/v1/redelivery-scope`, corpo `{contract:"dfl.tracking.access",version:1,action:"redelivery-scope",scope_handle}`. Resposta: `{contract:"dfl.tracking.redelivery",version:1,externalOrderId}` somente para link válido, não revogado nem vencido, de pedido do Site em ocorrência de entrega.
- O número do pedido nunca vai ao navegador; recado e referência já enviados não aparecem pelo link.
- Decisão técnica do executor (revisável pelo dono): como quem lê o link não está autorizado a agir, o pedido e o aceite de taxa exigem os 4 últimos números do telefone do pedido, com no máximo 5 erros por tentativa de entrega.

## Reconferência visual dos 81 registros — 28/12/2026 (lado do Site)
As 81 capturas foram abertas e vistas uma a uma (folhas de contato). Imagens 1–3 e 27 são contexto, não referência visual; as telas do Entregas seguem com o executor do Entregas.

Conferido em tela, em laboratório local, cartão de quem comprou sem conta, 360 px: oferta, aguardando, confirmada, taxa proposta, aceita, paga, recusada, de volta para a rua com e sem taxa. Sem transbordamento.

| Divergência achada | Referência | Situação |
|---|---|---|
| Sem conta não via "A caminho de novo" nem a taxa a pagar na entrega | 52–53 | corrigido (a163c59); visto em tela |
| Ao virar a próxima parada, o aviso da taxa sumia | 52–53 | corrigido (a163c59); só teste automatizado |
| Taxa paga sem a conta fechada (original, taxa, total atualizado) | 61 | corrigido (7d22eca); visto em tela |

Adaptação mantida: sem conta, o cartão não mostra o endereço na nova tentativa (imagens 13 e 21), porque o aparelho e a consulta sem conta não guardam endereço. Decisão do executor, revisável pelo dono.

Não reconferido em tela nesta rodada: cliente logado, link público (desligado) e telas de endereço (55–58). "Localização já confirmada" (58) segue sem dado vindo do Entregas. Não houve ensaio entre as duas homologações.

## Publicação na HML do Site — 28/12/2026
Autorizada pelo dono: "Autorizo publicar a a50768c com [hml] só na homologação do Site". Este registro é o commit marcado; o código é o mesmo da a50768c. Produção, merge e mensagens reais continuam suspensos.
