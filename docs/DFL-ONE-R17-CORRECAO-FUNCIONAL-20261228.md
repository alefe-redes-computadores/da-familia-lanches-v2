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
