# HML do Site: candidata congelada e matriz cumulativa (26/12/2026)

## Identificação
- **Código em homologação:** `e127a8bb713ae1034767f4f213e7d8870c5a89a4` (PR #188), CI 9/9.
- **SHA publicado:** a HML só constrói commit com a marca de publicação; o commit publicado acrescenta apenas documentos,
  testes e candidatas em `docs/`. A faixa da HML mostra o SHA publicado. Conferência do código idêntico:
  `git diff --stat e127a8b <sha-publicado> -- src public package.json package-lock.json next.config.ts vercel.json` deve sair vazio.
- **Versão anterior na HML:** `e2f60b7` (código da `da4f1e7`), `dpl_6kF8T7Pq3EBv2Dnyks5tog2r7XZn`. Só é substituída depois do
  encerramento confirmado da rodada do Muse.
- **Condições para publicar (dono, 26/12/2026):** encerramento ou suspensão formal da rodada anterior confirmado pelo Muse;
  cota disponível na Vercel, sem contorno; mesmo conteúdo funcional e verificações verdes no SHA publicado.
- **Pendente:** confirmação do Muse (não há canal direto dele com o executor do Site).
- **Preservado:** mesmas contas, sessão, segredo de acesso e dados sintéticos. Sem seed nem reset. Mensagens e recibos desligados.

## A. Novo desde a versão que está na HML (conferir na tela)
| # | Onde | O que conferir |
| --- | --- | --- |
| A1 | Admin › Cardápio › lista | Combo com item pausado aparece "Fora de venda", diz o motivo e tem "Abrir <item>"; a contagem da categoria não o conta à venda |
| A2 | Admin › Cardápio › editor do combo | Aviso do motivo no topo; salvar não reativa nada sozinho |
| A3 | Escolha de bairro | Botão de mais opções com toque confortável |
| A4 | Sacola › limpar | A confirmação em dois toques continua visível |

## B. Regressão cumulativa (refazer o essencial da rodada anterior)
Combo com item pausado não pode ser comprado (cardápio, Bão, sacola antiga); cardápio e busca, Bão (recomendar, comparar, montar, orçamento, indisponível), personalização, sacola, checkout e Pix de
homologação, conta, meus pedidos, acompanhamento, canais, Admin e Gestor. Larguras 320, 360, 390, 430 px e computador;
teclado aberto e fonte ampliada.

## C. Depende das duas homologações (não bloqueia o individual)
Só com a HML do Entregas em `520124e9` ou posterior (hoje serve `f06c706e`):
| # | Fluxo | Esperado |
| --- | --- | --- |
| C1 | Pedido de nova entrega pelo acompanhamento | loja confirma; nada prometido antes |
| C2 | Taxa: proposta, aceite, recusa | sem saída antes do aceite; total original preservado |
| C3 | Segunda saída e conclusão | taxa só aparece paga com o recebimento registrado |
| C4 | Link de acompanhamento | reabre; só o próprio pedido; 48 h só consulta; revogado não abre |

## D. Não exercitável na HML (certificado só em laboratório; continua não homologado)
- Mensagens pelo WhatsApp e seus estados: a HML não tem o serviço de mensagens configurado.
- Recibos de enviada, entregue e lida: preparados, não publicados (`integration/delivery-receipts/`).
- Prazo de 30 dias do link: exige o tempo correr; conferido por teste com relógio simulado.

## Confirmações da candidata `e127a8b`
| Item | Evidência |
| --- | --- |
| 36 testes antigos reconciliados | registro do check obrigatório nesse SHA: 36 de 36 executados, sem falha |
| Link reutilizável: validade, expiração, revogação | `test-d05-reusable-link.cjs` (Entregas `520124e9`) e `test-site-r25-p9-handoff.cjs` (30 dias aceito, 31 recusado) |
| Link reutilizável: isolamento entre lojas e pedidos | `lab-site-link-isolation.cjs` (acrescentado depois; usa o código do Entregas `520124e9`) |
| Site × Entregas × BOT | `lab-site-entregas-bot.cjs`, 12 cenários simulados |
| Taxas, retentativas, repetição e concorrência | mesmo ensaio, `lab-site-redelivery-bot.cjs` e job `postgres-fence` |
| Estados de comunicação só com prova | `test-site-mensagens-estados.cjs` |
