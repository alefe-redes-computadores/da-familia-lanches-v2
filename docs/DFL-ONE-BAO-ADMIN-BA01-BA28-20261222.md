# Bão administrativo — reconciliação BA01–BA28 (22/12/2026)

Fonte: relatório de descoberta do Muse (BA01–BA28) e conceitos CX27–CX30, conciliados com o código vigente da PR #188.
"Existente"/"parcial" foi conferido por presença no código; não é homologação visual nem física.

Estados: **E** existente · **P** parcial · **N** nova (não feita) · **D** depende de dono, contrato ou homologação · **F** feita nesta etapa.

| BA | Tema | Estado | O que existe / o que falta |
|----|------|--------|----------------------------|
| 01 | Oferta duplicada/canibalização | F | Conferência no editor (`offerCheck`), pergunta antes de salvar repetida; auditoria comercial já apontava preços diferentes. Falta registrar a justificativa (dado novo). |
| 02 | Preço "de" e economia | F/P | Soma dos avulsos, economia e aviso de "de" acima da soma, sem trocar preço. Não há histórico do preço praticado; não há "por pessoa" (não presumir). |
| 03 | Composição única | P | `bundleItems` + editor de composição; agora avisa item anunciado e não vinculado. "Serve X" depende do dono. |
| 04 | Qualidade do catálogo | E/P | `CatalogQualityPanel`, completude, auditorias. Falta ordenar por vendas e limite de sugestão (dono define). |
| 05 | Adicionais e retiradas | E/P | Grupos, mínimo/máximo e retiradas por ingrediente. Falta aviso de preço vizinho. |
| 06 | Campanha sazonal | P/D | Campanhas visuais com vigência; Natal depende de decisão do dono; conferência de oferta cobre composição igual. |
| 07 | Horários e exceções | E | `settings/store` único, com exceções respeitadas no agendamento. A divergência 17:55 × 19:30 vista na HML não foi reproduzida aqui. |
| 08 | Canais e links | F/D | Rotas próprias e central de canais. Falta o dono colar o iFood Premium; verificação periódica automática não feita. |
| 09 | Ruptura | P/F | Pausa em lote; agora o editor mostra quantas ofertas um item pausado afeta. Motivo/retorno previsto não existem. |
| 10 | Cupom visível | F/P | Faixa de boas-vindas, Bão responde, sacola anuncia; a tela de cupons diz onde o BEMVINDO10 aparece. |
| 11 | Origem e resultados | F | Acessos, pedidos, vendas e ticket por origem. |
| 12 | Respostas com link | F | Respostas prontas para copiar; nada é enviado sozinho. |
| 13 | Central de atenção | P | Pulso de pedidos por etapa e central de avisos. Ordem por risco com motivo ainda não existe. |
| 14 | Consequência antes da ação | P/F | Cancelamento mostra o texto que o cliente vai ler. Efeito em pontos/Entregas não é calculado. |
| 15 | Falha em linguagem humana | P | Cartões de saúde e erros tratados; não padronizado em todas as telas. |
| 16 | Variação explicada | P | Frase do Bão nos resultados por link; painel geral não explica variação. |
| 17 | Cliente como relação | N/D | Sem visão de cliente; envolve dados pessoais e consentimento: decisão do dono. |
| 18 | Fidelidade | P/D | Regras no Admin; simulação de mudança não feita; parâmetros são do dono. |
| 19 | Notificações | E/P | Central de avisos do Admin; sem silenciar por turno. |
| 20 | Permissões/HML | F | Conta de teste só na HML, revogável. Papéis de produção: decisão do dono. |
| 21 | Identidade do ambiente | E | Faixa HML e versão. A conferir na próxima candidata. |
| 22 | Saúde das integrações | E/D | Painéis de saúde/360. Prova ponta a ponta depende de homologação Site↔Entregas. |
| 23 | Prévia e histórico de mudança | P/N | Prévia em boas-vindas, produto e cupom; histórico com desfazer exige contrato de dados novo. |
| 24 | Busca do Admin | E | Busca global do Admin. Buscas salvas inteligentes não existem. |
| 25 | Formulário preventivo | P | Validações antes de salvar; rascunho recuperável não em todos. |
| 26 | Padrão visual no Admin | P | Pedidos e canais refeitos; demais telas pendentes. |
| 27 | Sem redundância | P | Revisão junto das telas pendentes. |
| 28 | Trabalho repetitivo | E/P | Operações em lote com prévia. Fechamento de turno guiado parcial. |

## Verificação no cardápio público (só leitura, 22/12/2026)
- A oferta duplicada do Combo Família Uai não aparece mais.
- Sem a bebida vinculada na composição: Combo Apruma, Combo Bitela, 3 Trem + 1 Fanta 1L.
- Preço "de" acima da soma dos itens: Casal Tradicional, Família Tradicional, Família Uai. Pode ser preço praticado antes: decisão do dono.
