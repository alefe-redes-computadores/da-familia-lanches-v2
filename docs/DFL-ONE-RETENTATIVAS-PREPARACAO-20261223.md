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

### Segundo defeito, do lado do Site (correção de uma conclusão anterior)
Teste do `consumeDflEntregasEvent` real com banco simulado, sequência falha (rota r1) → saída na mesma rota → atribuição à rota r2 → saída na r2:
- **Sem** autoridade de posição: a saída na mesma rota é recusada (relógio = início da rota); a rota nova limpa a falha.
- **Com** autoridade de posição (`deliveryTrackingPositionRevision` no pedido): nada limpa a falha até a conclusão. `preservePosition` não grava o evento, `positionRouteMatches` recusa a saída da rota nova e o instantâneo de posição exclui pedidos em `delivery.failed`.

Portanto emitir `delivery.failed` sem ajustar o Site pode trocar um aviso errado por outro. O Site precisa aprender a retomada (por exemplo, pela identidade da nova visita) e ser publicado antes ou junto.

Aviso ao cliente: `delivery.failed` cria intenção `delivery_failed`. O envio depende de `delivery.failed` estar em `DFL_MESSAGING_R11_APPROVED_EVENTS` (valor de produção não conferido); não há chave própria. `failedReason` é gravado sem validação em `deliveryFailedReason` e não aparece em tela; usar códigos fechados e não variar o motivo sob o mesmo identificador de evento.

## Contrato proposto (a combinar com o Entregas)
- **Identidade:** `attempt_id` é a chave do evento (`delivery.failed` uma vez por tentativa). Pedido, visita, tentativa e rota continuam separados.
- **Estados:** tentativa frustrada não muda o estado comercial do pedido. Devolvido não recebe posição nem próxima parada e não conta à frente dos outros (inclusive na autoridade de posição).
- **Retomada:** nova rota já gera novo `out_for_delivery` (identidade inclui rota e saída). Na **mesma rota** não há sinal de retomada e o Site ficaria em "precisa de atenção" até a conclusão; a identidade da retomada precisa incluir a visita. Atenção: o Site recusa o avanço comercial por saída quando o último evento foi `delivery.failed`.
- **Comunicação:** nova rota pode gerar outra mensagem "saiu para entrega"; confirmar se é desejado. Nenhuma mensagem de falha sem decisão do dono.
- **Concorrência e idempotência:** reaproveitar recibo de entrada, impressão digital do evento e relógio por evento já existentes; duplo toque não cria segunda tentativa nem segundo pagamento.
- **Recuperação:** o reconciliador reemite a partir do registro da tentativa; sem fila nova.
- **Pagamentos:** pagamento original preservado. Remuneração do motoboy é independente de cobrança ao cliente. Não existe contrato de cobrança adicional.
- **Sem contrato hoje:** cliente pedir nova tentativa ou enviar localização pelo acompanhamento; nova taxa; validade, reenvio e revogação do link no Site.

## Alinhado com o executor do Entregas (23/12/2026)
- Defeito reproduzido também por ele; registro dele em `docs/ONE-RETENTATIVAS-PREPARACAO-20261223.md` (branch `claude/epic-fermat-is4y8s`).
- Autoridade, no documento da entrega: `delivery_attempts` (tentativa, id estável), `return_to_store` (estado atual, nulo ao reinserir), `redelivery_visits` (nova visita confirmada, ligada por `attempt_id`).
- Ordem adotada: tirar o devolvido da contagem; `delivery.failed` só depois de o Site aprender a retomada.
- Nenhuma implementação iniciada nem decisão do dono sobre remuneração, aviso ou nova taxa.

## Ordem sugerida
1. Site aprende a sair do estado de falha (compatível com o Entregas atual); depois o Entregas passa a emitir `delivery.failed` e a tirar o devolvido da contagem. Tirar da contagem não depende do Site.
2. Texto do Site para a nova saída.
3. Tentativa guiada no Entregas (L03), com cobrança e remuneração separadas na prévia.
4. Pedido de nova tentativa pelo cliente: novo evento Site → Entregas. Entregas publica primeiro; o Site só mostra a ação quando o Entregas declarar a capacidade (mesmo padrão do "Revisar itens").
5. Cobrança adicional, somente se o dono decidir.

## Decisões do dono (definidas em 23/12/2026)
- **D01 Cobrança:** retentativa gratuita por padrão; o operador pode cobrar caso a caso, só com apresentação clara e aceite do cliente antes da nova saída; nunca automática; valor original intacto; sem cobrança duplicada; remuneração do motoboy independente.
- **D02 Solicitação:** pelo acompanhamento; a loja confirma a disponibilidade; o cliente pode atualizar observação, referência e localização sem apagar o anterior; nada de promessa antes da confirmação; Bão e Ligeiro participam do ciclo.
- **D03 Comunicação:** automática como objetivo, só com ocorrência confirmada e após homologação independente; envio manual, recuperação e reenvio controlado como contingência.
- **D04 Encerramento:** decisão humana; tratamento financeiro e reembolso registrados; Ligeiro aponta pendências; nunca encerrar pedido pago automaticamente.

## Segunda rodada (23/12/2026): transições, produção e implantação

### Produção, conferida só em leitura
- Site `43cc8ff`, Entregas `d36a878`. Nenhum dos dois tem autoridade de posição; `DFL_TRACKING_POSITION_REVISION_V1` não existe em nenhum dos dois projetos. O travamento com posição é risco das candidatas, se a chave for ligada.
- `DFL_MESSAGING_R11_*` são sigilosas e não foram lidas: não se sabe se `delivery.failed` ou `delivery.next_stop` estão liberados para envio.
- O defeito original (devolvido como "próximo") vale para o código de produção dos dois lados.

### Transições simuladas
`consumeDflEntregasEvent` real (produção e candidata, com e sem posição) e `eventTypes` real do Entregas; banco e impressão digital substituídos.

| Caso | Sem posição (produção e candidata) | Candidata com posição |
|---|---|---|
| Falha e depois `next_stop` do devolvido | **aviso de falha é apagado; volta "Prepare-se"** | mantém a falha |
| Saída com relógio anterior à falha (mesma rota, ou rota que já estava na rua) | **preso em "precisa de atenção"** | idem |
| Rota nova atribuída, ainda na loja | "Sua entrega já está na operação" (status "Saiu para Entrega") | preso na falha |
| Rota nova iniciada depois da falha | limpa a falha | **preso na falha** |
| Falha antiga atrasada depois da nova saída | ignorada | sem falha |
| Falha repetida / segunda falha | correta | correta |
| Falha depois de entregue / entrega depois da falha | "Pedido entregue" | idem |
| Rota encerrada com o devolvido | "Situação a confirmar" | mantém a falha |
| Mesmo id de evento com conteúdo diferente | recusado como conflito (candidata) | idem |
| Devolvido retirado da rota | nenhum evento: o Site mantém o último estado | idem |

Do lado do Entregas: devolvido que é o primeiro pendente, após outra entrega concluída, gera `next_stop` (pode disparar o aviso "você é o próximo"; as políticas manuais excluem o devolvido, o reconciliador não). Os seguintes continuam contando a parada.

### Repercussões
- **Previsão:** o Site não publica horário de chegada; nada a corrigir ali.
- **Posição na fila:** o devolvido conta à frente (Entregas).
- **Notificações:** risco de "você é o próximo" para quem não recebeu; mensagem de falha depende da decisão 3.
- **Acompanhamento do Entregas:** `delivery_issue` permanece enquanto houver qualquer tentativa, mesmo após novo envio (falha histórica prevalecendo).
- **Bão:** `describeBaoOrders` responde só pelo estado comercial; diria "saiu para entrega" enquanto a faixa mostra a ocorrência (leitura do código).
- **Ligeiro:** o histórico de tentativa por destino (`departureStopRisks`) é correto; `operationalLifecycle` mantém o rótulo `tentativa_registrada` até concluir, sem bloquear a ação.

### Implantação e volta atrás
| Passo | Publica | Compatível com o outro lado antigo? | Voltar atrás |
|---|---|---|---|
| 1. Devolvido fora da contagem e sem `next_stop`/posição (inclui autoridade de posição) | Entregas | sim, sem contrato novo | reverter |
| 2. Sair da falha por identidade da nova visita (não só relógio); Bão considera a ocorrência | Site | sim, inerte sem `delivery.failed` | reverter enquanto o passo 3 estiver desligado |
| 3. Emitir `delivery.failed` (uma por `attempt_id`, hora da tentativa) e retomada identificada, atrás de chave | Entregas | exige o passo 2 | desligar a chave; não reverter o passo 2 com a chave ligada |
| 4. Pedido de nova tentativa pelo cliente | Entregas, depois Site | por capacidade declarada | esconder a ação |

Antes do passo 3: conferir no painel se `delivery.failed` está fora dos eventos liberados. Manter a chave de posição desligada até o passo 2.

Não coberto: emulador de Firestore com os dois aplicativos juntos, comportamento do bot no Supabase e aparelho físico.

## Terceira rodada (23/12/2026): contratos para as decisões

### O que existe e o que falta
| Decisão | Reaproveitar | Falta |
|---|---|---|
| D01 | Confirmação manual de Pix no Admin; dinheiro na entrega; remuneração `redelivery_fee` | Registro próprio da cobrança, ligado à tentativa. A revisão de pedido (`admin/orders/revise`) **não serve**: só muda total de pedido em dinheiro, não pago e antes da saída |
| D02 | Acesso do cliente (conta ou convidado), capacidade de acompanhamento, `order.contact_corrected` | Evento de solicitação Site → Entregas e resposta Entregas → Site; tela da loja; histórico dos dados anteriores a conferir |
| D03 | Intenções de mensagem, consentimento, R11, idempotência por evento | Modelo da mensagem, chave própria, envio e reenvio manual da ocorrência (Entregas) |
| D04 | Fechamento de turno (já separa devolvidos), Ligeiro | Registro do encerramento e do tratamento financeiro; pendências no fechamento |

### Contrato proposto (aguarda o Entregas)
- `delivery.failed`: `attemptId`, `failedReason` em código, `occurred_at` = hora da tentativa.
- Saída que retoma: `delivery.out_for_delivery` com `afterAttemptId`; `occurred_at` ≥ reinserção.
- Cobrança adicional (entidade própria, chave = `attemptId`): proposta → aceita pelo cliente → paga ou dispensada; recusada/expirada não gera saída com cobrança. Total do pedido e pagamento original não mudam.
- Solicitação: `order.redelivery_requested` (dados novos + versão) e resposta `delivery.redelivery_decided` (confirmada, ajustada, recusada). O Site só mostra o botão quando o Entregas declarar a capacidade.

### Ensaio do passo 2 (Site), não aplicado
`docs/retentativas/site-passo2-ensaio.patch`, sobre a candidata 8077f4a, feito em cópia isolada.
- Sai da falha pela identidade da tentativa superada (vale em rota já iniciada e com autoridade de posição); falha superada não volta; posição, próxima parada, fim de rota e rota só atribuída não apagam a ocorrência.
- Bão responde "precisa de atenção" em vez de "saiu para entrega".
- Aviso automático com chave própria `DFL_BOT_DELIVERY_FAILED_ENABLED`, desligada, além da lista de eventos.
- Teste novo (incluído no patch e no fluxo do CI). `tsc` limpo; 230 comandos dos três fluxos: 22 falham igual com e sem a mudança (ambiente local), nenhuma falha nova. CI real não executado.
- Aplicar: `git apply docs/retentativas/site-passo2-ensaio.patch`, quando o Guardian autorizar.

### Volta atrás
Se o Entregas for revertido depois de emitir falhas, uma rota nova e mais recente ainda libera o pedido (sem autoridade de posição). Com a posição ligada, só a conclusão libera: desligar a chave de posição antes de reverter.

## Alinhamento com o Entregas (23/12/2026)
Desenho dele: dfl-entregas `c8ef745d`, `docs/ONE-RETENTATIVAS-PREPARACAO-20261223.md`. Ele assume o passo 1 (inclui o acompanhamento sem falha superada); o Site fica com o passo 2.

Contrato aceito, com três condições:
1. O Entregas passa a gravar a reinserção (`redispatch {after_attempt_id, at}`). APK antigo não grava: **o passo 3 só liga depois do APK novo**; sem o campo, não há `afterAttemptId`.
2. `afterAttemptId` entra na identidade da saída, para a volta à mesma rota não repetir o id do evento.
3. `delivery.failed` só quando houver devolução à loja (`return_to_store`).

Cobrança: registro próprio `redelivery-fee:{entrega}:{tentativa}`. O Entregas atual recusa `order.redelivery_requested`: o botão do Site depende de capacidade declarada.

### Onde o cliente do Site pede e aceita
- **Conta:** rota de servidor com o token do Firebase e conferência do dono do pedido (mesmo padrão das rotas `api/customer`).
- **Convidado:** a mesma rota com `orderId` + `trackingKey`, a prova já usada em `guest-order-status`; essa rota precisa devolver também o estado da solicitação e o valor proposto. A chave vive no aparelho da compra.
- O servidor grava; o aparelho só lê. O aceite leva o valor e a versão apresentados, e é recusado se mudaram.
- Link público de acompanhamento continua só de leitura. Pedido manual ou de WhatsApp é tratado pelo Entregas.

### Como o Bão lê a ocorrência
Dos mesmos pedidos de "Meus pedidos" (`deliveryTrackingEvent`; no convidado, devolvido por `guest-order-status`). O ensaio cobre a ocorrência; estados de solicitação e cobrança entram pelo mesmo registro, sem segunda autoridade.

Passo 1 ensaiado pelo Entregas e não aplicado: dfl-entregas `docs/ONE-RETENTATIVAS-ENSAIO-PASSO1.patch` (commit `553cc1f0`; resultado informado por ele, não conferido aqui). Ele manterá `afterAttemptId` mesmo com a falha desligada.

## Quarta rodada (23/12/2026): pacote R1 completo

As três partes foram extraídas juntas: integridade conferida (só falta o ZIP executivo, expandido em pasta), 81 imagens iguais ao índice e todas vistas. O pacote se declara preparado e não liberado para execução; os HEADs citados nele estão desatualizados. Nenhum gate G01–G12 foi executado. Imagens e fontes não são versionadas (repositório público).

### O que o pacote acrescenta a D01–D04 (R01–R04, R09)
| Pedido pelo pacote (imagem) | Situação hoje | Lado |
|---|---|---|
| Pedido de retorno pelo link **ou** WhatsApp, e registro manual do que veio por ligação/WhatsApp (40–48) | não existe; o Site cobre só o caminho do cliente já descrito | Entregas; Site no acompanhamento e em "Meus pedidos" |
| Disponibilidade, motivo, referência e localização opcionais; tela se adapta ao que veio (13, 21, 40–42) | não existe | ambos |
| Operador confirma, **ajusta ou rejeita** (14, 16) | só "confirmada/ajustada/recusada" no contrato proposto | Entregas |
| Taxa: sem cobrança, cobrar ou **definir depois** (não confirma enquanto indefinida) (16–19) | não existe | Entregas |
| Proposta, aceita e paga visíveis no pedido, sem mudar o valor original (59–61) | não existe | Site |
| Cliente com mais de um pedido ativo: escolher o pedido (50) | não existe | Entregas |
| Três estados no acompanhamento: precisa de ajuda, solicitação recebida, a caminho de novo (51–53) | só a ocorrência (ensaio do passo 2) | Site |
| Mensagens conforme origem e informação recebida; aviso incremental ao motoboy, sem automatizar; "copiada" não é "enviada" (12, 17, 34–35, 43–45) | não existe para retorno | Entregas/bot |
| Corrigir conclusão acidental e realocar sem criar visita ou pagamento; retentativa não baixa estoque de novo (37, 68) | a conferir no Entregas | Entregas |

Ficam para frentes próprias (R05–R08, R10–R13): aprendizado e duplicidade de endereços, saneamento de clientes, estoque, acerto e imagens. As imagens 13, 51–53 e 59–61 são referência mínima das telas do Site, não texto literal.

### Link de acompanhamento (R03): conferido no código, não testado hospedado
Base: Entregas `claude/epic-fermat-is4y8s` (`lib/tracking/gate1/storage.ts`, `http.ts`), Site 8077f4a (`acompanhar/api/session/route.ts`, `lib/tracking/server.ts`).
- O link é de **uso único**: a primeira abertura consome (`single_use_v1`), mesmo que seja do operador. Depois, só o mesmo navegador reabre, por 30 minutos.
- Validade pedida na emissão: 5 a 1440 minutos; automático e plataformas, 90.
- Com um acesso ativo, emitir outro devolve `already_active` (inclusive vencido, enquanto não for revogado). Só o hash é guardado: não há como reenviar o mesmo link.
- O pacote pede leitura reutilizável, vários aparelhos, validade pelo ciclo do pedido, gerar outro sem invalidar o anterior, reenviar e revogar. **Nada disso cabe no modelo atual**: é mudança de contrato de segurança, com o Entregas como autoridade, e o passo que emite `delivery.failed` não depende dela. O botão de pedir retorno no link público depende.
- Cuidado ao tornar reutilizável: quem tiver o link vê a tela. O link público deve continuar mostrando o mínimo atual (sem endereço nem pagamento, ainda que o conceito 51–53 os desenhe); detalhes completos só na conta ou no aparelho da compra. Pedir retorno é ação e precisa de autorização própria, separada da leitura.

### Decisão do dono que o pacote deixa aberta
Por quanto tempo o link continua abrindo depois da entrega ou do encerramento. A imagem 20 sugere 48 horas e diz que não é regra. Recomendação: enquanto o pedido estiver aberto e até 48 horas depois, só leitura, com revogação manual. Taxa, remuneração e reembolso, citados como pendentes no pacote, já estão cobertos por D01, D04 e pela regra de remuneração existente.
