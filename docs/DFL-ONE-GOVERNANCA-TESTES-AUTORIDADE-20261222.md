# Governança permanente: hierarquia de autoridade e testes (22/12/2026)

Fonte canônica da regra: `AGENTS.md` (seção "Hierarquia de autoridade e governança de testes"). Este arquivo guarda o índice de autoridade e o registro das justificativas; não repete a regra.

## Índice de autoridade (onde está cada coisa)
- Regras permanentes e proteções: `AGENTS.md` (`CLAUDE.md` só referencia).
- Design DNA absorvido: `docs/DFL-ONE-DESIGN-DNA-ABSORCAO-20261221.md`.
- Convergência com o patrimônio GPT, estado do catálogo/Bão, limites honestos: `docs/DFL-ONE-CONVERGENCIA-SITE-GPT-20261221.md`.
- Homologação: `docs/DFL-HML-SEED-MUSE-20261221.md`.
- Memória persistente do projeto Claude: nota de constituição ONE (feedback), mantida em um único lugar, com adendos datados.
- Continuidade/sucessão: PR #188 (rascunho) na branch `claude/dazzling-brown-nhjuyu`; não abrir branch concorrente; sem merge/publicação/troca da candidata HML sem ordem do dono.

## Reconciliação de instruções antigas
- "Não enfraquecer testes (atualizar os obsoletos)": mantida e esclarecida; atualizar teste obsoleto é obrigação, enfraquecer não é.
- "Preservar o desenho porque o teste fixa": revogada como justificativa.

## Registro de testes atualizados por evolução autorizada
| Teste | Antes fixava | Agora protege |
|---|---|---|
| `test-cx-first-impression` | título "Personalize seu {nome}" | cabeçalho leve (`tone="light"`), nome do item no corpo |
| `test-campaign-banner-reserve` | reserva do aviso sempre ativa | reserva existe e é devolvida se o horário demora |
| `test-customer-experience-browser`, `test-site-r10-assist` | rótulo "DFL Assist" | rótulo "Abrir o Bão" e ausência do nome legado |
| `test-site-catalogo-completude(-browser)` | lote por padronização, medidores antigos | lote só no campo de retiradas, confirmações explícitas, lista plana |
| `test-site-r102-preopening`, `test-site-r236-operational-final` | assinaturas exatas de código | mesmo contrato, assinatura evolutiva |

## Pendências de varredura de testes legados
Testes fora dos fluxos obrigatórios que já falhavam antes (r10 parcial, r28, r32, r55, r77p2) fixam estruturas antigas e não estão registrados em nenhum fluxo; ver se ainda representam proteção real ou devem ser modernizados/aposentados com justificativa.

## Varredura dos dez testes antigos fora do CI (22/12/2026)

Todos já falhavam antes da rodada e foram investigados e modernizados (garantia funcional preservada ou reforçada) e **registrados no CI** (passo "Testes antigos modernizados" em `site-sales-protection.yml`). Novo apoio: `scripts/lib/ts-module-loader.cjs` (carrega módulos TypeScript com o alias `@/`, para testar comportamento em vez de texto).

| Teste | Por que estava obsoleto | O que passou a garantir |
|---|---|---|
| r14 bairro primeiro | Placeholder "Bairro completo" substituído por exemplo com bairros reais | Mesma garantia (um campo de bairro, rua e número) com o texto atual |
| r27 premium | Carregava o motor sem resolver importações; porções agora vêm das unidades declaradas | Executa o motor real; combo do exemplo referencia um lanche real; Bão lê só catálogo confirmado |
| r30 premium | Pins de texto/CSS antigos (trava de rolagem, comentários de seção, mensagens) | Trava de rolagem compartilhada, foco, Escape/Tab, regra de oferta vinculada |
| r34 checkout-care | Telefone de exemplo `99999-9999` é rejeitado de propósito pela regra de telefone | Exemplos com número válido fictício; mesma lógica de prontidão |
| r35 / r36 | Assinatura de `finishOrder` mudou (escolha de avisos); repetição de pedido virou plano verificado por assinatura | Ação "Ir ao campo"; repetir pedido só com cardápio e carrinho idênticos ao da confirmação |
| r37 gate | Dependia do pin de repetição de pedido | Aponta para o plano de repetição que valida os adicionais |
| r235 / r250 | Total por quantidade, validação com repetição de adicional, rótulo de campanha por atributo, Bão em três arquivos | Mesmas garantias nas estruturas atuais |
| v88 r3 | A recuperação consulta a mesma tentativa antes de alegar falha | Mantém incerto só quando a consulta não encontra o pedido; nunca novo POST |
