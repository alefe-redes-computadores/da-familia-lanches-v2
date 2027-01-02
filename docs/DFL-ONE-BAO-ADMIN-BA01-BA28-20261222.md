# Bão administrativo — reconciliação BA01–BA28 (22/12/2026)

Fonte: relatório de descoberta do Muse (BA01–BA28) e conceitos CX27–CX30, conciliados com o código vigente da PR #188.
"Existente"/"parcial" foi conferido por presença no código; não é homologação visual nem física.

Estados: **E** existente · **P** parcial · **N** nova (não feita) · **D** depende de dono, contrato ou homologação · **F** feita nesta etapa.

| BA | Tema | Estado | O que existe / o que falta |
|----|------|--------|----------------------------|
| 01 | Oferta duplicada/canibalização | F | Conferência no editor (`offerCheck`), pergunta antes de salvar repetida; auditoria comercial já apontava preços diferentes. Falta registrar a justificativa (dado novo). |
| 02 | Preço "de" e economia | F/P | Soma dos avulsos, economia e aviso de "de" acima da soma, sem trocar preço. Não há histórico do preço praticado; o cliente vê "por lanche" nas ofertas; "por pessoa" segue sem presumir. |
| 03 | Composição única | P | `bundleItems` + editor de composição; agora avisa item anunciado e não vinculado. "Serve X" depende do dono. |
| 04 | Qualidade do catálogo | E/P | `CatalogQualityPanel`, completude, auditorias. Falta ordenar por vendas e limite de sugestão (dono define). |
| 05 | Adicionais e retiradas | E/P | Grupos, mínimo/máximo e retiradas por ingrediente. O editor aponta adicional parecido com outro preço. |
| 06 | Campanha sazonal | P/D | Campanhas visuais com vigência; Natal depende de decisão do dono; conferência de oferta cobre composição igual. |
| 07 | Horários e exceções | E | `settings/store` único, com exceções respeitadas no agendamento. A divergência 17:55 × 19:30 vista na HML não foi reproduzida aqui. |
| 08 | Canais e links | F/D | Rotas próprias e central de canais. Falta o dono colar o iFood Premium; verificação periódica automática não feita. |
| 09 | Ruptura | P/F | Pausa em lote; agora o editor mostra quantas ofertas um item pausado afeta. Motivo e previsão de volta ficam só no painel. |
| 10 | Cupom visível | F/P | Faixa de boas-vindas, Bão responde, sacola anuncia; a tela de cupons diz onde o BEMVINDO10 aparece. |
| 11 | Origem e resultados | F | Acessos, pedidos, vendas e ticket por origem. |
| 12 | Respostas com link | F | Respostas prontas para copiar; nada é enviado sozinho. |
| 13 | Central de atenção | P | Pulso por etapa, motivo no cartão e agendado vencido no topo da fila. Sem prazo inventado; risco por tempo de preparo depende do dono. |
| 14 | Consequência antes da ação | P/F | Cancelamento mostra o texto que o cliente vai ler e o que fica por fazer (Pix recebido, preparo, entrega, agenda). Efeito em pontos de fidelidade e no Entregas não é calculado. |
| 15 | Falha em linguagem humana | P | Cartões de saúde e erros tratados; não padronizado em todas as telas. |
| 16 | Variação explicada | P | Relatórios comparam ontem e 7 dias encerrados com o período anterior (pedidos e valor médio), sem atribuir causa. Aponta o produto que mais subiu e o que mais caiu (23/12). Falta 30 dias. |
| 17 | Cliente como relação | F/P | Ficha na janela do pedido com os pedidos carregados e o consentimento registrado; sem base de clientes própria. |
| 18 | Fidelidade | F/D | Simulação da regra (salva × nesta tela) sobre pedidos carregados; parâmetros são do dono. |
| 19 | Notificações | E/P | Central de avisos do Admin; lembretes de agendamento podem ser silenciados até o dia seguinte. |
| 20 | Permissões/HML | F | Conta de teste só na HML, revogável. Papéis de produção: decisão do dono. |
| 21 | Identidade do ambiente | E | Faixa HML e versão. A conferir na próxima candidata. |
| 22 | Saúde das integrações | E/D | Painéis de saúde/360. Prova ponta a ponta depende de homologação Site↔Entregas. |
| 23 | Prévia e histórico de mudança | F/P | Histórico com desfazer em fidelidade, funcionamento e canais. Cupons: desfazer a última mudança da sessão. Catálogo tem backup de lote. |
| 24 | Busca do Admin | E | Busca global do Admin. Buscas salvas inteligentes não existem. |
| 25 | Formulário preventivo | P | Validações antes de salvar; rascunho recuperável não em todos. |
| 26 | Padrão visual no Admin | P | Pedidos e canais refeitos; demais telas pendentes. |
| 27 | Sem redundância | P | Revisão junto das telas pendentes. |
| 28 | Trabalho repetitivo | E/P | Operações em lote com prévia. "Fechar o turno" (Gestão › Saúde) confere pedidos em aberto, Pix, agendados, itens pausados e loja forçada aberta; não muda nada sozinho. |

## Verificação no cardápio público (só leitura, 22/12/2026)
- A oferta duplicada do Combo Família Uai não aparece mais.
- Sem a bebida vinculada na composição: Combo Apruma, Combo Bitela, 3 Trem + 1 Fanta 1L.
- Preço "de" acima da soma dos itens: Casal Tradicional, Família Tradicional, Família Uai. Pode ser preço praticado antes: decisão do dono.
