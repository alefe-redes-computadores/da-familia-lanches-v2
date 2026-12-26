# HML do Site: matriz MASTER cumulativa da candidata 86df9ed (26/12/2026)

## Identificação
- **Código em homologação:** `86df9ede938721c74b951c92820e862671062815` (PR #188). Inclui a `e127a8b`, a `969a189` e as correções posteriores.
- **SHA publicado:** o commit com a marca de publicação acrescenta apenas documentos. A faixa da HML mostra o SHA publicado. Conferência do
  código idêntico: `git diff --stat 86df9ed <sha-publicado> -- src public package.json package-lock.json next.config.ts vercel.json` sai vazio.
- **PUBLICADA:** `eb5f69e5cad053f1365168b051f049a38f2d6287`, deployment `dpl_EMb1aLVYY6KjWUJcwnDxxSNxoCRu`, pronta em 26/12/2026 ~23:30 UTC, em
  https://dfl-site-tracking-hml.vercel.app. Código do app idêntico ao da `86df9ed` (diferença vazia).
- **Conferido depois de publicar:** selo HML mostrando `eb5f69e`; canais do rodapé fictícios (`.invalid`); `/whats` para em "canais reais estão
  desligados"; serviço de avisos do Admin na versão nova; nos registros dos primeiros minutos, nenhuma saída bloqueada (poucas páginas abertas).
- **Gates:** 9 verificações automáticas verdes no SHA publicado; na mesma árvore, localmente, os conjuntos `contract` e `customer-browser`
  (que não disparam neste commit), os testes de proteção e a checagem de tipos, sem falha.
- **Versão substituída:** `969a189`, `dpl_AAVrsarvXh1NG1cmtvvSYyh3956t`, guardada para retorno.
- **Liberação (dono, 26/12/2026, relatando o Muse):** homologação da `969a189` não iniciada; substituição pela `86df9ed` liberada.
- **Preservado:** mesmas contas, sessão, segredo de acesso, dados sintéticos e evidências. Sem seed nem reset. Mensagens e recibos desligados.

## Acesso e condições objetivas de homologação
- **Endereço:** https://dfl-site-tracking-hml.vercel.app, com o mesmo acesso protegido da rodada anterior (o segredo não se repete aqui).
- **Antes de começar:** anotar o SHA mostrado na faixa da HML e conferir que é o informado na entrega. SHA diferente: não homologar.
- **Resultado por item:** aprovado, reprovado ou não exercitado, com largura de tela e evidência (captura). Não exercitado não é aprovado.
- **Aprovação do Site individual:** A e B sem item reprovado. Problema de dados, preço, pagamento ou segurança reprova a candidata.
- **Não fazer:** seed, reset, troca de segredo, envio real de mensagem ou qualquer ação em produção.
- **Fora desta aprovação:** C (integrada, depois da HML do Entregas) e D (só laboratório).

## Achados do parecer sobre a `b6f29aa` (preservados; reconferir na tela)
Correções já presentes na candidata. Nenhuma está homologada: o resultado é do Muse. O texto original do parecer prevalece sobre este resumo.
| Achado (como citado no mandato de reconciliação) | O que mudou | O que conferir |
| --- | --- | --- |
| F1 Bão com vários critérios na mesma fala | `716e69a` | "Quero o lanche mais barato com bacon, até R$ 15. Qual é e por quê?" e variações inéditas |
| F2 (alta) Admin, Gestor e Centro de Homologação sem caminho a partir da tela do cliente (texto recuperado pelo Muse) | nenhuma mudança na tela do cliente: não se cria atalho administrativo nem se afrouxa o acesso. Faltava só o número no parecer | entrar por `/admin` e `/hml` com a conta autorizada; conta sem permissão continua barrada. Central de Canais segue no F9 |
| F3 Bão com favoritos, endereços, fidelidade, datas e itens em falta | `8d7feb0` | perguntar estando logado e sem dados |
| F4 e F8 histórico, miniaturas, cancelamento sem motivo, totais e relatórios | `716e69a`, `c8d3fc9` | cliente e Admin no mesmo pedido; relatório com pedidos entregues |
| F5 checkout e meios de pagamento | `c433080` | bandeiras e vales só os cadastrados |
| F6 sobreposições, concordância e rótulos | `19d1420`, `c62e285` | textos no singular e plural; faixa da HML sem cobrir ações |
| F7 verdade operacional do pedido HML-1001 | totais só com parcelas que fecham (`c8d3fc9`) | **causa não comprovada.** Cliente e Admin leem o mesmo campo `total` de `Pedidos/HML-1001`, e a semente grava R$ 38,99. O "Admin batia com o banco" foi medido no banco de laboratório, não no da HML. Falta capturar, na mesma hora, as duas telas com itens, subtotal, taxa, total e situação |
| F9 Central de Canais Oficiais e estados de mensagem | `697c3d6` e estados com prova | entrada própria no Admin; envio real continua fora |

## A. Novo desde a versão que estava na HML (conferir na tela)
| # | Onde | O que conferir |
| --- | --- | --- |
| A1 | Admin › pedido › "Abrir no Entregas", aviso de pedido novo, botões de compartilhar | levam ao ambiente de teste, nunca ao app, painel ou site reais |
| A2 | Qualquer tela da HML | tentar abrir link externo ou compartilhar texto avisa que o teste não sai; login Google continua funcionando |
| A3 | Admin › Histórico | pedidos encerrados aparecem; sem leitura confirmada mostra "—" e aviso, nunca zero |
| A4 | Cliente × Admin, mesmo pedido (F7) | mesma hora: itens, subtotal, taxa, total, situação e conta usada; repetir depois de recarregar e em sessão nova |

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

## Depois da publicação de `969a189`

Na HML publicada, "Abrir no Entregas" (Admin), o aviso de pedido novo e os dois botões de compartilhar ainda apontam para o app, o painel e o site reais. Corrigido no commit seguinte (autoridade única em `src/lib/environmentLinks.ts`), **ainda não publicado**: no teste atual, não usar "Abrir no Entregas".

## Isolamento e autoridade do pedido (mandato "HML Isolation & Order Authority Closure", 26/12/2026)

**Isolamento.** Já existiam a barreira de cliques e janelas (23/12) e os destinos por ambiente. Foram fechados: saída do servidor (só a lista permitida; provado com o site de teste rodando), compartilhamento, contato real salvo na Central de canais, Firebase de produção no serviço de avisos do Admin e login de qualquer `firebaseapp.com`. Gate permanente no `AGENTS.md`. Não exercitado na HML publicada.

**F7 / HML-1001.** Laboratório `tools/lab-pedido/equivalencia.cjs` (emulador, pedidos sintéticos da semente, app compilado): Cliente, Admin e banco mostraram o mesmo valor e situação na criação, em preparo, após revisão para R$ 65,97, após recarregar, em sessões novas, com o cliente sem rede (mantém o último confirmado e avisa) e nos dois históricos.
- Defeito comprovado e corrigido: com a consulta do histórico fora do ar, o Admin mostrava contagem zero sem aviso. Agora mostra "—" e "Não foi possível carregar o histórico".
- A divergência observada na HML (R$ 65,97 × R$ 38,99) **não foi reproduzida e a causa segue sem prova**. O banco da HML não foi lido. Para fechar: as duas telas no mesmo minuto, com itens, total, situação e a conta usada.

**F2.** O arquivo `Parecer cumulativo b6f29aa.md` não foi localizado. Segue pendente, sem presumir resolução.

## Checkpoint de sucessão (26/12/2026)

- **Publicada na HML:** `969a189` (`dpl_AAVrsarvXh1NG1cmtvvSYyh3956t`, a mais recente pronta). Conferido na Vercel.
- **Homologação em andamento na `969a189`:** não confirmada. O executor não tem canal com o Muse. Nenhuma chamada ao servidor da HML nos 55 minutos anteriores à consulta, o que não prova que não há rodada aberta.
- **Próxima candidata:** código da `86df9ed` (commits posteriores só de documentos). Não publicada.
- **Parecer original da `b6f29aa`:** recebido do dono (`Parecer_cumulativo_b6f29aa.md`). Traz F1, F3, F4, F5, F6, F7, F8 e F9. **Não há item F2 no arquivo**: segue pendente de recuperação. Substitui a linha "F2 não foi localizado o arquivo" acima.
- **F7:** o parecer registra também "histórico Admin 0 vs cliente". O defeito do histórico zerado sem aviso está corrigido na `86df9ed`; a divergência de status e total não foi reproduzida.
- **Critério do parecer para promoção:** F1, F7, F3, F4, F5, F8 e F9 corrigidos e revalidados na tela. Nenhum está homologado.

## Reconciliação do F2 e liberação (26/12/2026)
O Muse recuperou o F2 (linha na tabela acima) e confirmou a falha de numeração no parecer; substitui as menções anteriores a F2 pendente. **F7 segue aberto** até a equivalência ser comprovada na tela da HML.
