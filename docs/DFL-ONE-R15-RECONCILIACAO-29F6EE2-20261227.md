# R15: reconciliação do parecer do Muse sobre a 29f6ee2 (27/12/2026)

Candidata cumulativa na PR #188. Sem merge, sem produção, sem migração, sem envio real.

| Item | Situação | O que mudou | Prova |
| --- | --- | --- | --- |
| S01 pedido antigo perde o destino do adicional | implementado | o destino é recuperado só quando o recado automático do próprio servidor o diz por inteiro; senão fica "confirme com o cliente"; o registro original não é reescrito | `test-site-r15-pedido-integral.cjs` |
| S02 detalhe da cozinha | implementado e visto na tela | composição, pendências e recado no cartão e no detalhe | mesmo teste; captura de laboratório |
| S03 aceite de pedido incompleto ou agendado vencido | implementado | o servidor recusa sem conferência; preparo passa pela mesma regra; a recusa diz o que falta | mesmo teste; captura |
| S04 Bão ignora parte do pedido | implementado | várias mudanças são feitas uma a uma; o que não der é dito; bebida de combo é explicada | `test-site-r15-bao-multi.cjs`; conversa em laboratório |
| S05 lanches sem ingredientes | parcial: depende de cadastro | o editor oferece começar pela descrição publicada (sem salvar sozinho); nada é inventado | `test-admin-ingredientes-descricao.cjs` |
| S06 campanha com link privado | implementado | publicar recusa banner que não abre e destino de área da equipe; o site desvia destino privado antigo | `test-admin-campanha-midia.cjs` |
| S07 combos iguais com preços diferentes | diagnóstico implementado | também aponta cadastros antigos com o mesmo nome; correção é decisão do dono | `test-admin-atencao-unica.cjs`, `test-site-bao-gestor.cjs` |
| S08 indicadores | implementado | sino, filtro, central e Saúde contam igual; cancelamentos mostram o alcance; percentual só com base | `test-admin-atencao-unica.cjs`, `test-admin-ad13-relatorios-respostas.cjs` |
| S09 bandeiras, equipe, permissões | esclarecido | bandeiras 0 é falta de cadastro (agora explicado); a equipe de teste só existe na homologação; nenhuma permissão ampliada | tela |
| S10 notas divergentes | não reproduzido por inteiro | o parecer não diz quais notas; o recado antigo e a composição agora concordam (S01) | pedir ao Muse o exemplo |
| S11 pendências | ver abaixo | | |

## Retentativas D01–D05, Site x Entregas (adendo Cross-Platform)
Entregas conferido: `53129668` (branch dele), que está na homologação do Entregas.
| Decisão | Prova nesta rodada |
| --- | --- |
| D01 grátis por padrão, taxa só com aceite | `lab-site-entregas-bot.cjs` (12 cenários); jornada em navegador 320 px: taxa de R$ 7 proposta e aceita, total do pedido preservado; `test-redelivery-fee.cjs` (Entregas) |
| D02 cliente pede pelo acompanhamento | jornada em navegador: chave errada recusada (404), pedido gravado, um evento de saída, decisão repetida ignorada |
| D03 mensagens preparadas, envio desligado | `lab-site-redelivery-bot.cjs` (12 cenários, provedor simulado) |
| D04 encerramento humano | `test-redelivery-closure.cjs` (Entregas); o Site não encerra pedido sozinho |
| D05 link contínuo | `test-d05-reusable-link.cjs` (Entregas), `lab-site-link-isolation.cjs`; desligado até autorização |
Recibos de mensagem: `lab-site-delivery-receipts.cjs` (PostgreSQL descartável).

## Ainda não certificado (não é aprovação)
- Ensaio hospedado homologação x homologação das retentativas (precisa de alguém com navegador nas duas).
- BOT real: desligado.
- Aparelho físico.
- Comparação imagem a imagem com os 81 registros de retentativa: telas conferidas no laboratório, não lado a lado nesta rodada.

## Publicação
Esta é a candidata consolidada para a homologação (substitui a `29f6ee2`, que fica como retorno: `dpl_5SsFDLG8fn9FH7xfES6iCYtnUpiK`). Publicada somente depois dos checks obrigatórios verdes.
Gates locais no HEAD anterior: as únicas falhas são os 7 ensaios que pedem banco local, cópia do Entregas ou dependências externas; os 4 laboratórios de retentativa passam separadamente com eles.

## Rodada "Absolute Residual Closure" (após a 4fb93ee)

| Frente pedida | Estado |
|---|---|
| 1. Patrimônio GPT | Módulos e testes da branch `33cc1a5` estão nesta linha, menos `financeProjectionDev.ts`: projeção só de demonstração para o Finance, que segue apenas como fundação. Fora por decisão anterior. |
| 2. Central institucional | "Loja e horários" reúne horários, cadastro, pagamentos e Pix e agora leva a Canais, Entregas e Cardápio. `loja-12.cjs` 11/11 com as regras reais. |
| 3. Desenhos GOLD | Reconferidos nesta rodada os de retentativas e as telas citadas aqui. As pranchas CX/ER não foram revistas uma a uma de novo: seguem com o estado das matrizes. |
| 4. 81 registros | `DFL-ONE-R15-81-REGISTROS-20261227.md`. |
| 5. Toques | Carrossel 32×44; campo da busca na altura da caixa. |
| 6. S05/S09/S10 | S05 e S09 dependem de cadastro do proprietário. S10 (notas) segue não reproduzido: o parecer não identifica quais. |
| 7. BOT isolado | 13 cenários com provedor simulado, incluindo a mensagem de campanha. Nada publicado. |
| 8. Entregas | Ensaios refeitos contra `9b087d78` (bilaterais 4/4, retentativas e D05 ok). |

Não certificado: as duas HML publicadas juntas, robô real, aparelho físico, homologação independente. `aprendizado.cjs` não roda até o fim neste ambiente (o login do painel depende de um endereço bloqueado aqui).

Após a publicação da a928563 (27/12, 20:38 UTC): combo e pedido na cozinha recapturados a 360 px e comparados com as pranchas de composição de combo: conformes. Achado: o exemplo do campo "Diga ao Bão" aparecia cortado; encurtado (ainda não publicado). Ensaios entre os dois refeitos com o Entregas 2ab74387.

## Rodada "Independent Terminal Closure" (depois da 7cbecbda, 27/12/2026)
Conferência em laboratório, telas em 320–430 px, comparando com as pranchas aprovadas. **Não publicada na HML**: entra na próxima publicação consolidada.

Telas olhadas nesta rodada: início e cabeçalho, personalização de combo, sacola, fechamento, agendamento, página não encontrada, Nossa família, rodapé, menu, privacidade, busca (com erro e sem resultado), pedidos vazios, fidelidade, resposta do Bão; no painel, todas as seções de Gestão, detalhe do pedido, cardápio e menu do produto, editor de produto, novo cupom, campanhas, canal oficial e mensageria.

| Achado | Correção | Proteção |
| --- | --- | --- |
| Página 404 no visual escuro antigo, com título em caixa alta | visual claro atual | `test-site-pagina-404.cjs`, `test-site-css-governanca.cjs` |
| Nomes dos aplicativos quase invisíveis em superfície clara | tom claro | `test-site-canais-contraste.cjs` |
| Horário não publicado dito como falha de consulta | texto diz o que é | teste de canais oficiais |
| "Prefiro pedir agora" ilegível | texto escuro | `test-site-canais-contraste.cjs` |
| Menu do produto escondido sob a barra de baixo | rola para dentro da tela | idem |
| "Nova campanha" criava cópia de outra data e o editor ficava fora da tela | nasce em branco, editor aparece | `test-admin-campanha-nova.cjs` |
| Bão lia "sem cebola e coca" como tirar a coca | a coca vai à parte, com nome e preço, ou aviso de falta | `test-site-bao-atendimento.cjs` |
| "x-tudo" / "com tudo" trazia o lanche mais barato | traz o avulso mais completo | idem |
| Bão dizia "Isso está indisponível" ou avisava sobre combo pausado não pedido | nomeia o item; pedido com dois itens não vira aviso | `test-site-bao-perguntas-basicas.cjs` |

Situação:
- **Implementado, aguardando certificação independente:** S01–S04, S06, S08 e as correções acima; D01–D05 (laboratório contra o Entregas `8b307511`, 4 de 4, sem chamada externa).
- **Parcial / depende do dono:** S05 (ingredientes), S07 (qual combo fica), S09 (bandeiras). S10 não reproduzido: falta o exemplo.
- **Pendência interna conhecida:** a primeira tela carrega 386 KB de código comprimido contra 349 KB da versão no ar (+37 KB, funções novas; o banco de dados pesa 107 KB nas duas). Medido em laboratório; sem correção nesta rodada.
- **Não conferido lado a lado:** os 81 registros das retentativas e cada prancha CX/ER uma a uma; a amostra acima não certifica o restante.
- **Depende de terceiros:** ensaio D01–D05 entre as duas homologações publicadas (publicação do Entregas), BOT real (desligado), aparelho físico, homologação do Muse.
