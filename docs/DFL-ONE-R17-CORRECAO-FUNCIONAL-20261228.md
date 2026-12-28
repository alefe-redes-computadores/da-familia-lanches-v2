# Guardian R17 — correção funcional terminal (Site, PR #188)

Partida: candidata homologada `87cacee` (veredito Muse: HOLD). O relatório do Muse R17 não chegou a este executor:
os itens abaixo partem do texto do mandato do dono e de reprodução própria em laboratório (emuladores). O que
depende do relatório está dito como não verificado.

| Item | O que foi reproduzido | Correção | Situação |
|---|---|---|---|
| S01 cancelamento (1013) | A operação em si funcionou (cliente e Admin, com recarga). Defeitos reais: cancelamento do cliente gravado sem motivo nem hora; agendado sem data nos dois lados. | Grava autor, hora e motivo; os dois lados mostram o mesmo; sem data é avisado. | Corrigido e visto na tela. A "falha recorrente" como erro de operação **não foi reproduzida**. |
| S02 cozinha/expedição | "Já conferi" liberava avanço sem a informação. | Só avança com o conteúdo do item, o horário e o endereço gravados; o servidor confere. | Corrigido; campo visto na tela. |
| S03 acesso × Equipe | Na homologação, a tela Equipe listava contas que o banco não deixa entrar; conta de teste recebe recusa ao avançar pedido. | Tela mostra quem entra em cada ambiente; aviso claro. Nenhuma permissão nova, nenhuma regra publicada. | Parcial: liberar teste para avançar pedido é decisão do dono. |
| S04 campanhas | Botão podia levar a página inexistente. | Só páginas existentes; link inválido salvo abre as ofertas; aviso quando o texto cita preço fora do cardápio. Cobrança: o servidor já recusa preço diferente do cadastro. | Corrigido; divergência específica vista pelo Muse **não identificada**. Preço escrito dentro da arte (imagem) não é conferido. |
| S05 Bão | Presa a pessoas/limite antigos; "tiver" e "sábado" viravam ingrediente; agendamento não entendido. | Conversa única para pessoas, limite, outra opção e horário. | Corrigido; mesma conversa repetida no laboratório. |
| S06 coerência | Coberto por S01 (datas, horários, estado). Endereços: R16-S05. | — | Sem novo defeito reproduzido. |
| S07 preservação | Suíte local completa. | — | Ver CI. |
| S08 regressões | `test-site-cancelamento-coerente`, `test-site-campanha-link`, `test-site-bao-contexto-r17`; testes de etapas e do R15 atualizados (autodeclaração deixou de valer, por ordem do R17-S02). | — | Registrados no CI. |

Observação para a homologação: repetir a carga de dados sintéticos regrava os pedidos fictícios, inclusive devolve
um 1013 já cancelado para "Agendado". Não é falha do cancelamento.

D01–D05 seguem sem certificação bilateral; não foram reimplementados.

## Certificação automática
CI em `7feb6c8`: 9 de 9 verdes; `customer-browser` e `contract` (rodam só quando o código deles muda) verdes em
`3aa2225`, que difere de `7feb6c8` apenas num script de teste. Publicação única na homologação do Site, pedida no
mandato R17. Sem merge, produção, migração, regras de banco ou disparos reais.

## Contas de teste avançam pedidos na homologação (28/12/2026)

Decisão expressa do dono no chat do Site: "Autorizo as contas de teste da homologação a avançar pedidos, só lá". Alcance: rotas `orders/accept` e `orders/stage`, com a mesma conferência do que falta. Vale só com o ambiente de homologação isolado, conta Google verificada, liberada e não revogada. Produção, confirmação de Pix, revisão do pedido, cardápio, mídia e mensageria seguem só com a lista permanente. Nenhuma regra do banco mudou.

Certificação automática de `371b2cc`: verificações do GitHub verdes. Publicação somente na homologação.

## Continuidade — parecer R17 do Muse (28/12, candidata 87cacee)

Confrontado com o HEAD 98f4a96 e reproduzido em laboratório no modo de homologação (emuladores, dados do seed, grafia atual e antiga).

| Achado | Estado | O que foi feito / o que se sabe |
|---|---|---|
| S01 cancelamento do 1013 falhou 2x | Não reproduzido | Cancelar passou no servidor com todos os formatos históricos do seed e no navegador. A causa na HML não pôde ser lida (registros do servidor duram 1 h). Feito: uma nova tentativa automática em falha de conexão (repetir é seguro) e mensagem com o motivo. |
| S01/S06 Admin sem data e cliente com horário | Não reproduzido com dado atual | Cliente e Admin mostram o mesmo horário. A HML guarda pedidos do seed antigo, que podem não ter horário estruturado. |
| S02 1010 "Despachar" sem endereço | Causa encontrada e corrigida | Pedidos antigos gravam `Retirada`/`Entrega`; as telas e a trava só reconheciam `pickup`/`delivery`. Leitura única em `src/lib/fulfillment.ts`; o registro não é alterado. O reparo automático do seed antigo só roda quando o cardápio é recriado. |
| S03 Equipe não lista a conta de teste | Corrigido | A conta de teste vê a própria conta; a lista completa continua só para o proprietário. |
| S04 `/p/5uai` | Dado da HML | O link padrão aponta para `combo-5-uai`, que não existe no cardápio fictício. O cliente vê "item indisponível" e o Admin "Sem produto". Corrige-se escolhendo o produto no Admin. |
| S04 "campanha sem exibição" | Comportamento esperado | A única campanha ativa terminou em 30/11. |
| S04 84,99 x 79,98 | Não reproduzido | Não identificada a tela do 79,98; pedir ao Muse o caminho exato. |
| S05 "somos2", "combo teto38", novo horário | Causa encontrada e corrigida | Palavra grudada no número não era separada; "teto", "máx", "limite" e "orçamento" não eram lidos como valor; horário curto ("pras 21", "amanha as19") não mudava o agendamento da conversa. |
| Reagendar enviava no toque | Corrigido | Escolhe o horário e confirma; lista com rolagem própria e botão sempre visível. |
| S06 endereços divergentes | Parcial | Sem caso exato. A leitura de retirada antiga (que fazia o Admin tratar como entrega) foi corrigida. |

Decisão de negócio em aberto (não alterada): hoje é possível despachar pedido Pix sem recebimento confirmado. Bloquear é escolha do dono.

## Pix antecipado x Pix na entrega (regra do dono, 28/12/2026)
A distinção não existia. Agora o cliente escolhe no checkout (sem pré-seleção) e o pedido grava `pixMoment`.
- Antecipado: preparo liberado; despacho (ou entrega na retirada) só com o Pix confirmado, conferido no servidor.
- Na entrega/retirada: sai com recebimento pendente; a confirmação continua disponível, inclusive com o pedido finalizado.
- Pedido anterior, sem a escolha: não é bloqueado nem presumido pago.
- Homologação: a confirmação é registrável (somente pelo dono), sem aviso ao cliente. Produção segue a chave `DFL_BOT_PIX_CONFIRMATION_V2_ENABLED`.
- Entregas: o evento leva `pixMoment` quando existe; o tratamento lá depende do executor do Entregas (não certificado em conjunto).

Publicação HML: aplicativo do commit 9529139 (R17 + Pix), checks verdes; uma única publicação, sem produção, merge ou migração.

## Troca do momento do Pix pelo COMMAND (autorizada pelo dono, 28/12/2026)
- Ação nos detalhes do pedido, com confirmação "o cliente pediu a troca?". Rota `POST /api/admin/orders/pix-moment`, só administrador permanente (mesma autoridade da conferência do Pix).
- Só com Pix pendente e pedido não encerrado; passar a antecipado só antes de sair para entrega. Valores e situação do pagamento não mudam.
- Histórico no pedido (responsável, horário, antes e depois) e evento ao Entregas marcado `paymentMomentOnly`, sem aviso ao cliente.
- Laboratório: troca liberou o despacho na hora; conta de teste não vê a ação. Não certificado junto com o Entregas.

## Convergência II — parecer da candidata 32c20a453a75 (28/12/2026)

### Causa da diferença entre laboratório e homologação
Meus laboratórios nasciam com a carga fictícia atual. A homologação guarda pedidos gravados por cargas antigas (todos
na conta de teste, retirada em "Saiu para Entrega", agendado sem data), que a carga automática não regrava. Não li o
banco da homologação: a conclusão vem do histórico do código da carga e da reprodução com a carga de 23/12 em
emuladores. Regra daqui em diante: reproduzir achados também com a carga antiga.

| Achado | Reproduzido? | Situação |
|---|---|---|
| 1004 pronto no Admin x "aguardando" no cliente | Sim, com a carga antiga | Corrigido na leitura (registro intacto). |
| 1013 sem data | Sim: o registro antigo não tem data | As telas já avisam e pedem o horário. Nada foi inventado. |
| Bão: cupom "vale" respondia com suco Del Valle | Sim | Corrigido. |
| Bão: "reagendar" virava busca no cardápio | Sim | Corrigido: leva a Meus Pedidos. |
| Bão: "e amanhã às 20h?" perdia o assunto | Sim | Corrigido. |
| Confirmar habilitado sem escolher o momento do Pix | Sim (o envio já era recusado) | Botão travado até escolher. |
| Conta de teste sem conferir/trocar Pix | Sim: restrição de permissão, com mensagem de falha enganosa | Mensagem clara. Permissão não ampliada: decisão do dono. |
| Preparo/Concluir habilitados com Pix pendente | Comportamento da regra: só o antecipado trava a saída ou a retirada | Sem mudança. Pedido antigo não é bloqueado. |
| Link de R$ 49,99 não encontrado | O produto `combo-5-uai` não existe no cardápio fictício | Dado da homologação; a página avisa e leva às ofertas. |
| Cupom preso em "Conferindo" | Não | Pedir o caminho exato ao Muse. |
| Sacola: selo 2 e rótulo 0 | Não (selo e rótulo leem a mesma sacola) | Pedir o caminho exato. |
| Conta sem endereços x checkout | Não (as duas telas leem o mesmo perfil) | Pedir o caminho exato. |
| Papéis da equipe e D01–D05 | Não exercitados nesta rodada | Não certificados. |

Também achado na reprodução: os pedidos fictícios eram gravados sem `sourceSystem: dfl_site`, por isso nenhum deles
oferecia conferir ou trocar o Pix, nem ao proprietário. Corrigido para as próximas cargas. Os pedidos já gravados na
homologação continuam como estão: para certificar o Pix, fazer um pedido novo pelo Site (ou o dono repetir a carga,
o que regrava os pedidos fictícios).

## Adequação dos pedidos fictícios antigos (autorizada pelo dono em 28/12/2026, só HML)
- Roda uma vez, na primeira leitura do cardápio, só onde o gate da carga fictícia permite (nunca em produção).
- Acrescenta `sourceSystem: dfl_site` a HML-1001, 1004, 1005 e 1008 (só se fictício, Pix e sem origem).
  HML-1009, 1012 e 1013 ficam antigos de propósito. Nada de datas, pagamentos ou situação.
- Cópia integral em `hml_legacy_backups/{pedido}` na mesma transação, nunca sobrescrita.
- Desfazer: ação `revert-legacy` da rota do Centro de Homologação (só proprietário); não volta a aplicar.
- O app lê o antigo sem depender disso: retirada em rota vale como pronta **também no servidor** (a correção
  anterior só ajustava a tela, e o "Concluir retirada" seria recusado), e Pix antigo sem origem mostra aviso.
- Laboratório com a carga de 23/12: cópia, ajuste, conclusão da retirada 1004 e desfazer conferidos.

## Link de campanha
`/p/5uai` existe na medição de produção de 18/12; faltava o produto só no cardápio fictício (ausência de produto,
não defeito do link). Entra na HML como `combo-5-uai`, nome e preço do próprio link, sem composição.

## Papéis (laboratório, todas as rotas `api/admin`)
- Cliente: recusado em tudo. Conta de teste: lê os painéis e avança pedidos; todas as outras gravações recusadas.
- Segredos (chave Pix, avisos, acessos, mídia, push): conta de teste não lê.
- Banco da HML (regras publicadas em 21/12, segundo o dono): a conta de teste também pode editar cardápio e cupons
  diretamente. Não alterado. Produção não tem conta de teste.
- Cancelamento pelo cliente: mantido só para agendados.
