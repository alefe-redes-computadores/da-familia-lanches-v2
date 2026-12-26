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
