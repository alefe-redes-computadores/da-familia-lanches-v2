# Admin: segunda remessa de protótipos e problemas UX01–UX34 (18/12/2026)

Referência visual enviada pelo dono (feita por outro assistente, GPT). Vale o mesmo aviso do mandato AD01–AD15: são só referência, os nomes e números dos desenhos são fictícios. Regras permanentes continuam as do `DFL-CHECKPOINT-SITE-PAINEL-20261218-B.md`. O dono deu **total autonomia** para melhorar, inclusive mudanças maiores, e o objetivo é **um padrão de design único** em todo o painel.

Imagens em `docs/prototipos-admin-gpt/`: 08 (editar campanha por etapas), 09 (central de campanhas), 10 (problemas UX16–UX34), 11 (diretrizes), 12 (cupons compactos), 13 (problemas UX01–UX15), 14 (navegação e Gestão).

## Diretrizes
ONE EXPERIENCE (uma linguagem visual) · COMPACT FIRST (mais informação útil por tela) · CONTEXTUAL INTELLIGENCE (ações certas para o momento) · ZERO TECHNICAL LEAKAGE (nada técnico na operação diária) · PERFORMANCE FIRST (sem consultas desnecessárias) · ZERO REGRESSION (preservar as proteções).

## Problemas aprovados e estado
| ID | Problema | Proposta | Estado |
|---|---|---|---|
| UX01 | Menu principal ocupa muito espaço | Navegação inferior compacta | Feito (PR #64) |
| UX02 | Botão "Trocar ferramenta" grande | Diretório de gestão | Parcial: diretório feito (#61); o botão ainda existe dentro das ferramentas |
| UX03 | Títulos e informações repetidos | Cabeçalho único por área | Parcial (Cozinha #63) |
| UX04 | Cartões dentro de cartões | Superfícies mais limpas | A fazer |
| UX05 | Botões desproporcionais | Sistema unificado de ações | A fazer |
| UX06 | Amarelo em ações secundárias | Dourado só para ação principal | A fazer (Cardápio/Histórico já seguem) |
| UX07 | Termos técnicos (R29, R34, MSG-M5) | Diagnóstico avançado separado | A fazer |
| UX08 | Textos explicativos sempre visíveis | Divulgação progressiva | A fazer |
| UX09 | Cupons ocupando espaço | Lista compacta e expansível | A fazer (desenho 12) |
| UX10 | Exclusão com destaque exagerado | Menu contextual com confirmação | A fazer |
| UX11 | Agenda semanal muito extensa | Resumo compacto com edição individual | A fazer |
| UX12 | Estado da loja repetido | Central única de estado | Parcial (#63) |
| UX13 | Seletores inconsistentes | Componente compartilhado | Parcial (AdminChoiceSelect) |
| UX14 | Estados vazios com explicações extensas | Estados vazios objetivos | Parcial |
| UX15 | Imagem por caminho técnico | Seletor visual da Central de mídia | A fazer |
| UX16 | Vazamento de identificadores de engenharia | | A fazer |
| UX17 | Editor de campanhas muito vertical | Edição por etapas (desenho 08) | A fazer |
| UX18 | Sem separação entre edição e listagem | Central de campanhas (desenho 09) | A fazer |
| UX19 | Campos com bordas sobrepostas | | A fazer |
| UX20 | Checkboxes nativos fora da identidade | | A fazer |
| UX21 | Indicadores de seleção duplicados | | A fazer |
| UX22 | Listas com rolagem interna em páginas longas | | A fazer |
| UX23 | Identificadores internos de produtos expostos | | Feito no Cardápio (#67); conferir campanhas |
| UX24 | Sem miniaturas na seleção de produtos | | A fazer |
| UX25 | Caminhos de arquivo no lugar de imagens | | A fazer |
| UX26 | Prévia desktop pouco representativa no celular | | A fazer |
| UX27 | Prioridade numérica de campanhas sem contexto | | A fazer |
| UX28 | Botões de salvar e publicar inconsistentes | Salvar rascunho + Revisar publicação | A fazer |
| UX29 | Excesso de explicações sobre proteções internas | | A fazer |
| UX30 | Estados de campanha pouco diferenciados | Em exibição / Rascunho / Encerrada | A fazer |
| UX31 | Falta de padronização ortográfica e acentuação | | A fazer |
| UX32 | Possíveis bairros duplicados ("Alto Colina" × "Alto da Colina") | | A fazer (só conferir; não apagar bairros) |
| UX33 | Bairros por texto livre | Registros cadastrados | A fazer (cuidado: afeta fretes) |
| UX34 | Sem distinção entre configuração e ação operacional | | A fazer |

## Gestão (desenho 14)
Cartão "Loja fechada / Abre hoje às 17:55" no topo; itens com subtítulo (Loja e horários — agenda e funcionamento; Cupons e campanhas — promoções e descontos; Mensageria — comunicação com clientes; Entregas — configurações logísticas; Fidelidade — benefícios e relacionamento; Central de mídia — imagens e materiais; Saúde da operação — diagnóstico e integrações).

## Ordem sugerida
1. Subtítulos e cartão da loja na Gestão; tirar "Trocar ferramenta". 2. Cupons compactos. 3. Campanhas: central + edição por etapas. 4. Linguagem técnica fora da operação (UX07/UX16/UX29). 5. Padrão único de botões, campos e seletores. 6. Loja e horários (agenda resumida), Central de mídia, bairros (com cautela).
