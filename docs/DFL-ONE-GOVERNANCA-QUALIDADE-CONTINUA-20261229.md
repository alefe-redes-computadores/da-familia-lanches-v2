# Qualidade contínua — absorção no Site (29/12/2026)

## Já existia
AGENTS.md como fonte única; proteção de vendas obrigatória na PR (testes de dinheiro, pedido, permissão, isolamento da HML, composição, fundação do Bão, eficiência); Centro de Homologação; homologação independente do Muse.

## Lacunas achadas
155 testes antigos fora da esteira; 23 telas/APIs sem teste que as cite (lista em `scripts/data/quality-exceptions.json`, incluindo cópia da chave Pix, revisão de pedido no Admin e várias de mensageria); nada impedia tela nova sem teste, nem tirar teste da esteira.

## Criado agora
`scripts/test-site-governanca-qualidade.cjs`, na proteção de vendas. Provado com cinco regressões plantadas: API nova sem teste; teste solto; teste retirado da proteção; arquivo de teste apagado; `continue-on-error`.

## Situação por item (Q01–Q12)
| Item | Situação |
|---|---|
| Q01 Design | Parcial: só a fundação do Bão tem gate |
| Q02 Regressão visual | Não implementado: comparação de telas é manual |
| Q03 Jornada | Parcial: laboratório local, fora da esteira |
| Q04 Relações, Q05 Capacidades, Q06 Inteligência, Q07 Desempenho, Q08 Impacto | Parcial: testes por área; desempenho sem medição automática |
| Q09 Cobertura | Implementado, por citação da rota (não prova que o teste é bom) |
| Q10 Eficácia | Parcial: provado só para o gate novo |
| Q11 Integridade | Implementado para testes e esteira |
| Q12 Sucessão | Parcial: documentos e memória |

## Limites
O gate não julga a qualidade do teste nem da tela. Um teste que só cita a rota satisfaz a cobertura. Laboratório vivo de componentes não foi criado.
