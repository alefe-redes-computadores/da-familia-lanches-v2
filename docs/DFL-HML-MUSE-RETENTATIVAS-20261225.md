# Roteiro do Muse — ensaio bilateral de retentativas (Site HML × Entregas HML)

**Versões e diferenças vigentes (29/12/2026): ler antes `DFL-ONE-R18-ROTEIRO-BILATERAL-20261229.md`.**

**Estado em 25/12/2026: NÃO EXECUTADO.** Nenhum dos dois executores alcança a homologação por rede para criar o pedido; precisa de navegador. Nada abaixo é resultado obtido.

Acessos: os mesmos já autorizados e entregues pelo proprietário por canal privado. Nenhum segredo neste documento. Somente dados fictícios; nunca produção; **não** usar "Preparar dados", "Restaurar cenários" nem "Reset".

## Versões (anotar antes de começar)
| Sistema | Endereço | Como conferir | Esperado |
|---|---|---|---|
| Site | `https://dfl-site-tracking-hml.vercel.app` | SHA mostrado no `/hml` | `7f87379`, confirmado no ar em 25/12 11:06 UTC (ou posterior) |
| Entregas | `https://dfl-entregas-tracking-hml.vercel.app` | `/api/system/release` | `4069aed7`, confirmado no ar em 25/12 12:12 UTC (ou posterior). Pré-condição atendida. O envio de retornos também é recusado se o administrador de homologação estiver inativo |

Se o SHA mudar no meio do ensaio, recomeçar o caso.

## Contas (todas só de homologação)
| Papel | Conta | Como é liberada | Como revogar |
|---|---|---|---|
| Cliente no Site HML | conta de teste com login Google | qualquer login Google na HML | apagar pelo "Reset" do `/hml` (só o proprietário) |
| Admin do Site HML | `musehomologacao@gmail.com` | proprietário, em `/hml` › "Contas de teste no Admin" › "Liberar no Admin" | "Retirar acesso", na mesma tela |
| Entregas HML (inclui a tela de retornos) | conta de teste admitida | informado pelo executor do Entregas (4db4b57d): a conta admitida já abre `/entregas/retornos` | mesma lista e revogação da conta admitida |

## Pré-condições
- Loja do Site HML aberta e **fora** do Modo Plataforma (entrega própria disponível).
- Conta de teste do Site e acesso de administrador/motoboy de teste do Entregas HML.
- No projeto do Entregas HML, a integração usa (nomes informados pelo executor do Entregas; estado não relido): `DFL_SITE_INTEGRATION_URL`, `DFL_INTEGRATION_SIGNING_SECRET`, `DFL_REVERSE_INTEGRATION_RELAY_ENABLED`, `DFL_SITE_HML_BYPASS_SECRET`.
- Na tela de retornos do Entregas, depois de cada ação da loja, tocar em "Homologação: enviar atualizações ao Site" (existe só na homologação; informado pelo executor do Entregas, não exercitado). Se a tela recusar o acesso, parar e registrar.
- No projeto do Site HML já existem (conferido só pelo nome): `DFL_ENTREGAS_INTEGRATION_URL`, `DFL_INTEGRATION_SIGNING_SECRET`, `DFL_ENTREGAS_HML_BYPASS_SECRET`, `DFL_SITE_TRACKING_REDELIVERY_ENABLED`.

## Atualização (28/12/2026 UTC)
Par publicado: Site HML `7cbecbda` (conferido em `/api/health`) e Entregas HML `cc5e2fe` (conferida na Vercel). O executor do Entregas informa que `DFL_DELIVERY_FAILED_EMIT` foi criada só na HML dele, antes dessa publicação. O ensaio abaixo **continua não executado** e precisa de toque humano nas duas homologações; o link reutilizável (D05) segue desligado.

## Atualização (28/12/2026 UTC, tarde)
Versões informadas para o próximo ensaio: Site HML `594fd4e` (publicada às 12:01 UTC; conferir em `/api/health` antes de começar) e Entregas HML `d1b297bb` (informada pelo executor do Entregas e no quadro de status das frentes; conferir em `/api/system/release`). A próxima candidata do Site ainda não está publicada: se o ensaio rodar depois dela, anotar o SHA novo. Ensaio continua não executado.

## Atualização (28/12/2026 UTC, 9700219)
Autorizada pelo dono a publicação da `9700219` só na HML do Site (inclui o cancelar e reagendar do cliente pelo servidor). Conferir em `/api/health` o commit `[hml]` que a registra. Entregas HML: `ca261c27` (informada pelo executor do Entregas; conferir em `/api/system/release`).

## Etapas no Site e resultado esperado
1. Fazer um pedido de **entrega** (endereço fictício, Pix, sem pagar nada de verdade). Anotar o código de 8 caracteres. Esperado: "Pedido recebido. Falta o Pix!" e o pedido em "Meus pedidos".
2. No Entregas (toques informados pelo executor do Entregas, lidos no código e **não exercitados em HML**):
   - Loja › Caixa de entrada, aba Site (`/loja/caixa-de-entrada?aba=site`): liberar o pedido numa rota aberta. Esperado: sai da Caixa e entra na rota.
   - Na rota, "Iniciar rota" (conferência de saída). Esperado: rota "Na rua".
   - Na parada, "Não consegui entregar": escolher o motivo, marcar "Motoboy retornou à loja…", "Registrar tentativa". Esperado: sai das pendências da rota, sem baixa nem cobrança.
3. No Site, "Meus pedidos": esperado o quadro **"Quer pedir uma nova tentativa?"** com "Pedir nova tentativa". Total e pagamento inalterados.
4. Tocar em "Pedir nova tentativa", preencher recado "portão azul fictício" e referência "ao lado da praça fictícia", "Enviar pedido". Esperado: **"Solicitação recebida · Aguardando confirmação da loja."** e botão "Completar o recado".
5. No Entregas, "Retornos à loja" (`/entregas/retornos`): o cartão mostra "O cliente pediu nova tentativa" (se preciso, "Ver se o cliente já respondeu"). Conferir recado e referência. Abrir "Cobrar uma taxa (opcional)", R$ 5,00, "Propor taxa ao cliente". Esperado: "Aguardando o cliente aceitar" e reinserção bloqueada.
6. No Site: esperado **"A loja pode tentar de novo"**, "Nova taxa de entrega + R$ 5,00", total "se aceitar", e "Aceitar a taxa". Nada é cobrado sem o toque.
7. "Aceitar a taxa". Esperado: **"Nova tentativa confirmada · Taxa de R$ 5,00 aceita. O valor do pedido não muda."**
8. No Entregas: esperado "Taxa de R$ 5,00 aceita: cobrar na entrega". Com outra rota aberta, escolher em "Nova rota para reentrega" › "Reinserir na rota selecionada" › "Confirmar rota" › "Iniciar rota". Esperado: sem venda nova e sem baixa; no Site, o pedido volta a caminho, sem o aviso de falha.

## Casos adicionais (um pedido novo para cada)
| Caso | Ação da loja no Entregas | Esperado no Site |
|---|---|---|
| Sem cobrança | "Confirmar sem cobrança" (esperado: "Nova tentativa confirmada, sem cobrança") | "Nova tentativa confirmada · Sem cobrança extra." |
| Loja não confirma | recusar o pedido do cliente | "A loja não conseguiu confirmar" + "Falar com a loja" (não enviar a mensagem) |
| Remoção | após o envio, "Completar o recado" e apagar o recado | o recado some no Entregas; a referência permanece |

## Conferência dos pedidos finalizados (mesma sessão, depois da publicação)
Sem repor dados. Na mesma conta que mostrava "Finalizados 0": anotar o total em "Meus pedidos" (em andamento + histórico) e comparar com o Histórico do Admin, com Relatórios no filtro "Tudo" e com o quadro de fidelidade. Esperado: os pedidos gravados como "Entregue" aparecem como finalizados nos três, sem reduzir nenhuma contagem anterior. O resumo da conta recalcula na primeira abertura de "Meus pedidos". Registrar os números lidos; se algum continuar 0, anotar os códigos dos pedidos.

## Encerramento com pedido pendente (corrigido no Entregas, 28/12/2026)
Só vale com a HML do Entregas em `ca261c27` ou posterior. Cliente pede nova tentativa e, sem responder, a loja encerra o retorno: no Site deve aparecer "A loja não conseguiu confirmar" (depois de "Homologação: enviar atualizações ao Site"). Se a taxa já tiver recibo, nada muda no Site: a devolução é decisão humana.

## Critérios de aprovação (os dois lados ao mesmo tempo)
Aprovado somente se **todos** forem verdadeiros em cada caso executado:
1. O mesmo pedido fictício aparece nos dois sistemas com o mesmo código, itens e valores.
2. Nenhuma etapa cria pedido, venda, baixa ou cobrança adicional.
3. A taxa proposta só vale depois do toque do cliente; antes disso a reinserção fica bloqueada no Entregas.
4. O valor do pedido nunca muda; a taxa aparece separada, igual nos dois lados.
5. Repetir um toque (ou recarregar a página) não duplica solicitação, taxa nem parada.
6. O que o cliente apaga do recado some também no Entregas.
7. Nenhuma mensagem real é enviada.

Qualquer item não observado fica como **não verificado**, nunca como aprovado.

## Relato
Para cada etapa: versão dos dois lados, código do pedido fictício, esperado × obtido, captura. Sem captura, marcar como não verificado.
