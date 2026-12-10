# ONE DFL — contrato comercial versionado (proposta para coordenação, NÃO ATIVO)
Data 10/12/2026 • Guardian XXXVIII • PR Site #30.
Referência: mandato definitivo, seção 11. Contraparte Entregas PR #21 observada em e55676e280bc0b90f2b53becd500680a6fbbb3f2 (somente leitura). Os consumidores observados não declaram commercialVersion/changedFields. Não introduzir produtor ativo unilateralmente.

## Negociação
Preservar eventos order.created/order.updated, contato e Pix atuais até acordo explícito. Novo comando autenticado e versionado, desabilitado por padrão em ambos os lados até testes de compatibilidade. Entregas solicita; Site valida e grava; Entregas aplica projeção. IDs canônicos mapeados pelo vínculo existente, nunca inferidos de nome/telefone. Nenhum consentimento é inferido.

## Envelope proposto
- Comando: commandId, orderId, deliveryId, expectedCommercialVersion, operations [{field,op,value}], actor{id,role}, reason, correlationId. op=replace|clear, não tratar ausência como limpeza. Assinatura HMAC, anti-replay e fingerprint canônico; identidade técnica do sistema não substitui autorização de ator/papel.
- Site: valida versão CAS, vínculo, autoridade, estado, tipo, catálogo/taxa/total/horário/pagamento. Persistência atômica de alteração + versão monotônica + inbox + auditoria protegida + outbox. Repetição idêntica recebe mesma prova; conflito retorna versão atual sem mutação.
- Evento: order.commercial_updated (nome a confirmar), commercialVersion, changedFields/patch, snapshot final de campos permitidos, orderId/deliveryId, eventId, causationId, correlationId, occurredAt, versão do schema. Não reusar relógio de logística para comércio; atualização de Pix monotônica e separada.
- Entregas aplica apenas campos explícitos e versão consecutiva; versão igual ACK idempotente; lacuna dispara reconciliação autorizada; sem sobrescrever override operacional nem nota interna. Confirmar readback do consumidor.
- ACK: solicitado, validado, persistido no Site, outbox durável, aceito pelo receptor e projeção confirmada são estados distintos. Somente readback autenticado da versão/identidade comprova sincronização.

## Aceitação obrigatória bilateral
Campos permitidos por papel/estado, limpeza explícita, conflito, repetição, evento fora de ordem, lacuna, atraso, eco, pagamento monotônico, cálculo de taxa/total, rollback, acesso cruzado negado, dupla mensagem/pedido e isolamento de dados. Testes sintéticos antes de ativação. Não modificar infraestrutura compartilhada nem promover versão até compatibilidade de contrato demonstrada.

## Situação
Proposta não é implementação, ACK ou homologação. Nenhum endpoint ou evento genérico foi habilitado. Contato/Pix específicos existentes continuam independentes. Guardião MASTER deve coordenar a aprovação dos nomes, schema, allowlist e testes com executor Entregas; não abrir engenharia concorrente.

## Candidato executável — não ativado
O módulo `src/lib/integration/commercialCommandCandidate.ts` materializa somente a negociação: valida envelope, campos explícitos, limpeza, vínculo, actor, allowlist fornecida por autoridade, CAS, repetição, estados terminais, restrições conservadoras de pagamento/logística, lacuna de versão e estágio de ACK. Retorna **requires_authoritative_validation**, nunca "aplicado". Não é importado por produtor/consumidor ativo. Não armazena fingerprint em log (a representação canônica pode incluir dados pessoais; o backend futuro deve armazenar apenas digest). Falta acordo bilateral sobre nomes e campos, autenticação, política real por papel/estado, recálculo, transação, auditoria, outbox, consumidor e readback. Não constitui ativação de P0.1–P0.5.

## Continuidade convidado → conta (investigação)
O pedido guest atual deriva ID e fingerprint do actorId e clientRequestId, e a recuperação verifica userId original. Alterar userId/customerMode diretamente quebraria a recuperação idempotente e poderia alterar regras de fidelidade e mensagens. O Firestore autoriza leitura de Pedidos por userId e o tracking guest exige modo e chave originais. **Não reatribuir** esses campos. Proposta futura: vínculo separado por pedido, claim explícito com token autenticado + chave comprovada, proteção de dupla reivindicação e readback, projeção mínima de histórico, sem efeito em fidelidade/consentimentos, preservar recuperação original, não expor nota interna. Nesta PR apenas rascunho local recuperável com autorização explícita, isolamento de perfil e tentativa; histórico guest continua separado. Não declarar migração de pedidos concluída.
