# Fechamento residual da PR 188 (26/12/2026)

Mandato "ONE SITE — Absolute Residual Closure". Laboratório emulado com dados fictícios; sem HML, merge ou produção.

| Item | Estado | Proteção e evidência |
| --- | --- | --- |
| 01 Modularizar finalização do pedido, Cardápio Admin e conversa do Bão | implementado, aguardando certificação independente | `scripts/lib/feature-source.cjs` (testes leem a funcionalidade inteira) |
| 02 Guia, convite e botão flutuante na fundação do Bão | idem | `test-site-bao-fundacao.cjs` |
| 02 Combo com item pausado: fora de venda, explicado, com alternativas e sem troca automática | idem | `test-site-combo-indisponivel.cjs`, `test-site-sales-critical-r1.cjs` |
| 03 Admin: editor de produto (4 etapas), categoria, adicional, padronização, filtros, ordem e demais seções | idem, a 360 e 1280 px | abas retas, valor em uma só moldura, chave no adicional, rótulos corrigidos |
| 04 Reconciliação com as pranchas | parcial | só as superfícies acima foram reconferidas; o restante segue o estado das matrizes anteriores |

Mudança de comportamento: antes o servidor conferia só o próprio combo; agora recusa o pedido quando um item dele está pausado. Item sem vínculo no cadastro não bloqueia. O Admin continua mostrando o cadastro como foi salvo (sem aviso próprio no combo).

Continua sem certificação: aparelho físico, homologação independente (Muse), áreas do Admin que o roteiro não abriu (Cancelados e Notificações) e as linhas P/NV das matrizes anteriores.

## Registro de 26/12/2026 (autorização de HML)

A candidata de código é **da4f1e7** (CI 9/9). O commit que traz este registro só altera documentação; serve para a hospedagem da HML construir (ela ignora commit sem a marca). Autorizada só a HML; merge e produção em HOLD. Código posterior a da4f1e7 não entra na candidata da homologação do Muse.

| Item registrado | Estado na data do registro |
| --- | --- |
| GOLD 191: combos no Admin mostram qual componente suspendeu a venda e levam à resolução, sem mudar disponibilidade sozinhos | não implementado |
| Classificação individual dos testes legados que falham | em andamento |
| SQL recebido (`10_hml_fix_seed_context_dfl_personal.sql`): correção de dados fictícios de contexto na homologação do **DFL Finance**, não do Site; tem trava que aborta fora daquele ambiente; depende da tabela de guarda e das tabelas de contas, lançamentos, cartões e faturas. Não executado | identificado |
| Certificação de Cancelados e Notificações no Admin | pendente |
| Reconciliação das dependências do BOT e das retentativas | pendente |

## Depois do registro (26/12/2026)

A HML recebeu o código de da4f1e7 (commit e2f60b7). O que vem abaixo é posterior e **não está na HML**.

| Item | Estado |
| --- | --- |
| GOLD 191 (combo suspenso explicado no Admin) | implementado, aguardando certificação |
| Cancelados e Notificações no Admin | conferidos em laboratório a 320, 360 e 1280 px; falta aparelho físico e homologação independente |
| Testes antigos | ver `DFL-ONE-TESTES-ANTIGOS-MATRIZ-20261226.md` |
| Dependências do BOT e das retentativas | mapeadas na mesma matriz; chaves desligadas por padrão |
| SQL do DFL Finance | não executado |

## Consolidação terminal (26/12/2026)

- **Testes antigos:** 92 de 92 aprovados; equivalências em `DFL-ONE-TESTES-ANTIGOS-MATRIZ-20261226.md`.
- **Robô e retentativas:** textos aprovados, robô candidato desligado e não publicado, laboratório com 12 cenários (mesma matriz, seção "BOT").
- **Verificações do código:** commit fc05f88 com os 9 verificadores verdes (o de imagens públicas precisou ser repetido: uma imagem do site real respondeu 503 uma vez).
- **Evidências de tela:** as do fechamento residual; desde então não houve mudança visual além das já publicadas nesta PR (GOLD 191, botão de bairro com 44 px).
- **HML:** continua com o código da da4f1e7. Não publicada de novo para não trocar a versão durante a homologação do Muse.

### Condições para a homologação física (ainda não executada)
1. Publicar o SHA final na HML do Site (com `[hml]`), depois de o Muse liberar a versão atual.
2. Publicar a candidata atual do Entregas na HML dele (está em código anterior por limite da Vercel) e conferir `DFL_REDELIVERY_REQUEST_ENABLED` (não conferido).
3. Seguir `DFL-HML-MUSE-RETENTATIVAS-20261225.md`, só com dados fictícios, sem "Preparar dados" nem "Reset".
4. Conferir em aparelho real: sacola, Cancelados, Notificações, seletor de bairros e o combinado com o cliente no cartão do Entregas.
5. Mensagens do robô ficam fora deste ensaio: publicar e ligar dependem de autorização específica e de canário no número do dono.

Merge e produção em HOLD. O SQL do Finance não foi executado.
