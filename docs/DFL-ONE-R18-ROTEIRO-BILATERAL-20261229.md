# R18 — continuidade operacional: estado e roteiro para o Muse (29/12/2026, UTC)

**Candidata entregue para homologação independente. Sem merge, sem produção, sem mensagens reais. Nada abaixo é homologação: o ensaio nas duas homologações ainda não foi executado.**

## Versões

| Sistema | Endereço | Versão no ar | Como conferir |
|---|---|---|---|
| Site HML | `https://dfl-site-tracking-hml.vercel.app` | `fa3608b67457` (mesma árvore da `ce78458`; o commit só marca a publicação) | `/api/health`, lido às 11:03 UTC |
| Entregas HML | `https://dfl-entregas-tracking-hml.vercel.app` | `526845419f5f`, conferida pelo Site às 02:35 UTC | `/api/system/release` |

Retorno do Site, se preciso: `dpl_3oC1hXB6sCowedFSDxfbF1LCDg6p` (`0769ba27d9d5`). Publicação atual: `dpl_9CBuf4dXH2PhLhdCPMfyuaMTrk26`.

## Acesso (29/12)
As duas homologações ficam atrás do acesso da Vercel. O proprietário entrega ao Muse os dois endereços de acesso (não ficam neste documento). O do Site vence em 29/12 às 20:31 e o do Entregas em 30/12 às 00:18 (fuso não informado, provável UTC). Abrir os dois no mesmo navegador antes de começar.
Cenários: no Entregas, só foram exercitados em laboratório; o que está carregado na HML hospedada **não foi conferido**. Se faltar, faixa "Homologação" › Opções › "Carregar cenários"; não repetir sem necessidade. A rota deve nascer de um pedido novo ("Reinserir" só lista rotas reais abertas). Entrar exige conta de teste.
Anotar as duas versões antes de começar; se uma mudar no meio, recomeçar o caso.

## Regras do ensaio
Somente dados fictícios. Não usar "Preparar dados", "Restaurar cenários" nem "Reset". Não enviar mensagem a ninguém.
Para Pix, fazer **pedido novo pelo Site**: os pedidos `HML-10xx` não aceitam confirmação de Pix.

## Pix (Site → Entregas)
1. No Site, pedido de entrega com Pix, escolhendo "antecipado". Antes de escolher o momento, o pedido não segue.
2. Recarregar a página na revisão: voltam a etapa, o momento do Pix e, se houver, o agendamento.
3. No Admin do Site (conta de teste liberada), nos detalhes: o despacho fica travado até o Pix confirmado.
4. No Entregas: o pedido aparece com Pix antecipado pendente e não sai. Registrar o que a tela mostra.
5. No Admin do Site: "Conferir Pix" e confirmar. Esperado: "Pix confirmado · não cobrar" no Admin; Entregas libera a saída, sem cobrar de novo. Nenhum aviso ao cliente.
6. Segundo pedido, "na entrega": sai com recebimento pendente nos dois lados.
7. Terceiro pedido: "Trocar para Pix antecipado" e depois voltar. O momento muda nos dois lados; valor e situação do pagamento não mudam.

O executor do Entregas informa: Pix conferido em laboratório conjunto contra o Site `0bb79e23` (12 + 13 cenários e isolamento). Contra a `0769ba27`, ele informa 12 + 13 cenários e isolamento aprovados. No navegador (contra a `0bb79e23`): Pix, falha, pedido do cliente, confirmação e conclusão. Taxa, recusa, encerramento e link D05 não foram repetidos no navegador.

## Retentativas D01–D04
Seguir `DFL-HML-MUSE-RETENTATIVAS-20261225.md` (etapas, casos e critérios), pelo "Meus pedidos" da conta do cliente, com estas diferenças:
- O Site envia cada ação ao Entregas sozinho; não há botão a tocar no Site. O caminho do retorno Entregas → Site deve seguir o que o executor do Entregas registrar para a candidata dele. Se depender de um botão que só existe na homologação, anotar: isso não comprova o envio automático da produção.
- Na `526845419f5f` o envio de saída, falha, retorno e conclusão ao Site é automático também para a conta de teste (informado pelo executor do Entregas; o botão fica como reserva). Se precisar do botão, registrar como falha do envio automático.
- A HML do Site não tem o agendador de reenvio da produção: falha de transporte não é retentada sozinha ali.

### Toques no Entregas (informados pelo executor do Entregas, com pedido novo feito no Site)
- Entrar: `/hml` › "Entrar com a conta de administrador de teste". "Preparar / restaurar cenários" só se os cenários não estiverem lá (não repetir sem necessidade). "Ligar ensaio" uma vez, no início do D05.
- Saída: Caixa de Entrada (Site) › "Vincular rota" › "Criar nova rota" › motoboy › "Criar rota e vincular" › "Conferir e iniciar rota".
- Link: no pedido, "Histórico e acompanhamento" › "Emitir link privado" › "Copiar link para o cliente".
- D01: "Não consegui entregar"; cliente "Pedir nova tentativa" + 4 dígitos; em Retornos, escolher a rota › "Reinserir na rota selecionada".
- D02: repetir a falha; "Cobrar nova taxa de entrega" R$ 5,00 › "Propor taxa ao cliente"; para recusa, "Recusar".
- D03: só conferir a prévia em Retornos. D04: "Encerrar sem entregar" › "Confirmar encerramento". D05: reemitir e "Revogar link".
- Não tocar no botão manual de envio: o envio é automático nesta versão.

## D05 (link reutilizável)
Acompanhamento público ligado **só na HML do Site** em 29/12 (autorizado pelo proprietário); mesma `0769ba27` republicada (`dpl_3oC1hXB6sCowedFSDxfbF1LCDg6p`). Reverter: `DFL_SITE_TRACKING_ENABLED=0` e republicar.

Conferido às 02:22 UTC, sem nenhum pedido real:

| Chamada | Resultado |
|---|---|
| `/api/customer/tracking-capability` | `{"enabled":true}` |
| `/acompanhar` | 200 |
| estado sem sessão | 401 |
| link inventado | 404, cookies apagados |
| envio de outra origem | 404 |
| nova tentativa sem sessão | 404 |

Ainda não demonstrado: um link verdadeiro emitido pelo Entregas abrindo no Site.
O link mostra etapa, linha do tempo, entrega ou retirada e o primeiro nome do motoboy; sem endereço, itens, valores ou telefone. A nova tentativa pelo link pede os 4 últimos dígitos.
A HML fica atrás do acesso da Vercel: abrir primeiro o endereço de acesso do Muse e, no mesmo navegador, o link do pedido.

### Laboratório conjunto informado pelo executor do Entregas (Entregas `526845419f5f` × Site `0769ba27`)
Passaram: envio automático; D01; D02 (taxa aceita e registrada; recusa); D02×D04 (aceite antigo recusado, sem cobrança); D05 (o link reabre; revogado mostra "Este link foi desativado"); Pix antecipado, na entrega e troca do momento. É laboratório, **não** é teste nas duas homologações publicadas.
Achado dele, corrigido e publicado no Site: depois de "Encerrar sem entregar", o link mostra "Falar com a loja". Visto em navegador local; falta repetir D02 recusa/encerramento com os dois apps.

## Cupom e vitrine
1. No Admin do Site, pausar um cupom visível na vitrine (criar um fictício se não houver: a vitrine estava vazia em 29/12, 01:52 UTC).
2. Em outro aparelho, recarregar: o cupom deve sumir na hora; no pior caso, em 2 minutos. Anotar o tempo.
3. Sacola, checkout e Bão devem recusar o cupom pausado com o mesmo motivo.

Visto em laboratório local; a purga na borda só pode ser comprovada neste passo.

A correção da barreira da HML, que bloqueava o cache da Vercel, está publicada: nos registros desta publicação, de 10:56 a 11:03 UTC, não apareceu bloqueio. Este passo já pode ser feito.

## Pareceres do Muse
Recebidos pelo Site: R17 (HML `87cacee`) e Convergência (HML `32c20a453a75`). O confronto item a item está em `DFL-ONE-R17-CORRECAO-FUNCIONAL-20261228.md`.
**O texto do parecer terminal sobre a `0bb79e2` não foi encontrado** (anexos desta conversa, Drive e e-mail): os itens dele foram tratados pela lista do mandato, em `DFL-ONE-HOLD-BILATERAL-20261229.md`.

Itens dos dois pareceres recebidos que continuam sem fechamento:

| Item | Situação |
|---|---|
| Cancelamento do 1013 falhou duas vezes | Não reproduzido; há nova tentativa automática e motivo na tela |
| Preço 84,99 x 79,98 | Não reproduzido; falta o caminho exato |
| Sacola com selo 2 e rótulo 0 | Não reproduzido; falta o caminho exato |
| Conta sem endereços x checkout; endereços divergentes | Não reproduzido por inteiro; falta o caso exato |
| Bão com texto incoerente | Falta a frase exata |
| Papéis da equipe na HML publicada | Conferidos só em laboratório |
| D01–D05 | Não executados nas homologações |

## Relato
Para cada passo: versão dos dois lados, código do pedido fictício, esperado × obtido, captura. Sem captura, "não verificado".
