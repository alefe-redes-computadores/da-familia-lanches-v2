# ONE Design DNA + Bão — absorção e reconciliação (Site) — 21/12/2026

Registro de ciência (ZERO KNOWLEDGE LOSS). Fontes recebidas do proprietário: ONE Design DNA Master, caderno DFL Site & Bão, caderno DFL Entregas & Ligeiro, adendo E01 R2 e três pacotes de capturas conceituais (Entregas, Bão, geral). As imagens são referências conceituais; não provam aprovação individual nem são dados reais.

## 1. Norma que passa a valer em toda tela nova ou tocada
Identidade dark premium; densidade compacta; hierarquia clara; ícones Lucide; cores semânticas; ação principal inequívoca; divulgação progressiva; estados vazios e de erro honestos; sem caixas dentro de caixas, bordas em excesso, botões cinza genéricos, jargão técnico, truncamento, rolagem aninhada; foco, contraste, toque e área segura; fotos comerciais preservadas. Paleta ilustrativa (reconciliar com os tokens existentes, sem literalidade): #0C1012, #191E20, #242B2E, #78D6B1, #83C9EA, #E8C16D, #E58D8D. O padrão aprovado é o piso, não o teto.

## 2. Domínios do Bão (domínios funcionais, não módulos novos)
Core, Discovery, Knowledge, Memory, Learning, Voice, Journey, Presence, Experience, Gestão, Lab. Conceitos das referências (BAO-004…024): origem do conhecimento ("De onde vem essa informação?") com estados confirmado/em revisão/pendente; aprendizado coletivo supervisionado (sinônimo proposto, confirmado por humano); biblioteca de documentos-base; Bão antecipa decisões administrativas (datas como Natal, funcionamento excepcional, calendário); personalidade administrativa independente da exibida ao cliente; recomendações dentro do produto. Regra: nada de preço, disponibilidade, economia ou estado inventados; o cliente pode usar tudo sem assistente.

## 3. Reconciliação com o patrimônio existente (inspeção feita em 21/12)
| Patrimônio | Onde está | Situação |
|---|---|---|
| DFL Assist, recomendações, busca, carrinho inteligente | `main` (`src/components/layout/DFLAssist*`, `src/lib/dflAssist*`, `catalogSearch*`, `smartCart`) | Em produção/HML; Muse achou falhas (HML-09/10) |
| Contexto comercial do Bão, complementos proporcionais, top-up de benefício, autoridade única de catálogo, revisão comercial | branch `engineering/one-absolute-intelligence-gold` (engenharia ONE/GPT): 43 commits à frente e 11 atrás da `main`, 98 arquivos | **Não está na `main`.** Teste de junção em área separada: sem conflito de texto, checagem de tipos limpa, testes `one-bao-commercial-context`, `hml-conformidade-p0` e `hml-seed-gate` passam |
| Isolamento HML, faixa HML, versão real, Centro | `main` + PR #188 | Entregue/rascunho |

Atenção: a branch ONE toca contratos de pedido e integração (`integration/contracts`, `orderEvents`, `outboxRepository`, `pixConfirmation`, `commercialRevisionFence`). Por isso a junção à candidata HML é decisão de governança (proprietário/Guardian ONE), não automática. Nenhuma branch foi alterada pelo teste.

## 4. Cobertura efetiva dos conceitos (honesta)
- Implementado e verificado nesta engenharia: identificação HML, versão real, diagnóstico do Centro, pedidos sem índice (código; confirmação ao vivo pendente).
- Existe na branch ONE, ainda fora da `main`: contexto comercial/complementos proporcionais/top-up.
- Não implementado em lugar nenhum que eu tenha inspecionado: origem do conhecimento visível ao cliente, aprendizado coletivo supervisionado, biblioteca de conhecimento, calendário/Natal no Gestão, voz, memória individual controlável. Ficam como pendência, sem declarar como concluídos.

## 5. Responsabilidades
Entregas & Ligeiro (adendo E01 R2) pertencem ao executor do Entregas; este registro é só ciência e ponto de reconciliação. Nada aqui autoriza merge ou publicação.

## 6. Parecer do Guardian sobre a PR #188 — tratamento (21/12, noite)
- **R01:** além da faixa no topo, um selo "HML + versão" flutua sobre modais e o assistente (z-index máximo, sem capturar toque, 12px, área segura). Só existe no build HML.
- **R02:** versão vem de `VERCEL_GIT_COMMIT_SHA` do build. Correspondência SHA × PR × deployment × versão mostrada ao Muse será conferida após a publicação da candidata (ainda NÃO feita).
- **R03:** Muse homologa a jornada de cliente sem privilégio administrativo; a rota do Centro continua exigindo administrador verificado. Evidências sanitizadas de isolamento: seções 3.3/3.4 do documento de certificação.
- **R04 — causa NÃO comprovada.** Hipótese (índice composto ausente no Firebase `dfl-finance`) é só uma das possíveis; outras: regra, dado sem `userId`, `status` fora da lista, `data` ausente (a consulta ordena por `data`), rede/cache. Os índices exigidos pelas consultas existem em `firestore.indexes.json` (`userId+status+data desc` e `userId+data desc`), mas não consigo ler o console do Firebase HML daqui. Para fechar a causa: o Muse reproduz a tela e o erro agora mostra o **código** do Firestore (só em HML, ex.: `failed-precondition`, `permission-denied`). Reconciliação de índices (ação do dono/executor, sem dados envolvidos): publicar `firestore.indexes.json` no projeto `dfl-finance` (`firebase deploy --only firestore:indexes --project dfl-finance`) e esperar a construção dos índices.
- **Contingência (só HML):** sem índice, a lista usa consulta só por `userId` (isolamento por cliente preservado), **teto de 200 leituras**, ordenação e filtro de status no cliente. Limitação assumida: sem paginação além de 200 pedidos. Em produção nada mudou (o erro continua visível). Não é solução arquitetural; sai quando os índices forem publicados.
- **Seis testes legados** (`site-r235-mobile-conversion`, `site-r245-combo-joint`, `site-r250-assist-onboarding`, `site-r251-assist-nudge`, `site-r290-premium`, `customer-pwa-browser`): falham **igualmente na baseline (`main` sem as mudanças) e na candidata**, neste ambiente local. Expectativas intactas; causa provável é dependência de navegador/build local, não investigada a fundo.
