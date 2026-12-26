# "Combinado com o cliente" — lado do Site (contrato v1)

Parecer do Guardian favorável, colado pelo dono em 25/12/2026. Contraparte: `docs/DFL-ONE-CONTRATO-COMBINADO-BAO-LIGEIRO.md` no Entregas.

- Autoridade: `src/lib/orderAgreement.ts`. Gravado em `Pedidos.agreement` e enviado só em `order.created` (campo opcional).
- Envelope: `{version:1, expiresAt, facts:[{type:"dropoff",place} | {type:"window",from,to}]}`. Validade: 12 h a partir do horário agendado ou da criação.
- Tipos separados: retirada de ingrediente fica na personalização do item; pagamento no pedido; horário agendado é a autoridade (não leva janela). `without` não é enviado.
- A janela é preferência do cliente, nunca compromisso: o Site escreve "(não confirmado)".
- Entra na identidade do pedido (idempotência) só quando existe; pedidos sem combinado mantêm a identidade anterior.
- Verificado: laboratório Site (checkout → pedido → evento → painel → Meus pedidos) e o envelope lido pelo validador do Entregas (branch `claude/epic-fermat-is4y8s`).
- Pendente no Entregas: o cartão escreve "janela 20:00–20:30", sem dizer que não foi confirmada.
- Não feito: ensaio com os dois aplicativos publicados.
