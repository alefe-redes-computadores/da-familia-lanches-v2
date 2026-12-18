# Mandato: DFL ADMIN – Experiência administrativa absoluta (AD01–AD15)

Mandato em preparação, CONDICIONADO à aprovação visual do proprietário (Álefe). Autoridade soberana: Álefe. Executor: Claude Engineering. Coordenação/certificação: ONE Guardian MASTER (GPT). Leia primeiro `docs/DFL-CHECKPOINT-SITE-PAINEL-20261218-B.md` (regras permanentes, fluxo de merge/testes, o que já foi feito).

## Texto do pedido (do proprietário)
Escopo: AD01–AD15, conforme os protótipos (pasta `docs/prototipos-admin-gpt/`). Refatoração administrativa coesa, mobile-first e responsiva, preservando a identidade comercial do DFL.

Continuidade: consultar a main vigente e todas as melhorias posteriores à PR #35. Preservar integralmente performance, SEO, segurança, catálogo, miniaturas, proteções financeiras, contratos comerciais, funcionalidades e testes. NÃO reconstruir componentes já adequados.

Contratos transversais:
- Uma autoridade visual por componente.
- Navegação operacional persistente e contextual.
- Cartões compactos e informações progressivas.
- Inteligência baseada no estado real da operação.
- Eliminar mensagens, contadores e ações redundantes.
- Nenhuma informação operacional importante ocultada indevidamente.
- Ações críticas protegidas e contextualizadas.
- Zero exposição técnica desnecessária.
- Lucide e identidade Dark Premium DFL.
- Acessibilidade, legibilidade, responsividade e desempenho.
- Nenhum custo adicional sem autorização.

Certificação: comparar cada contrato AD01–AD15 com os protótipos; validar jornadas completas, estados vazios, operação ativa, pendências, conflitos, carregamento, erros e diferentes larguras. Preservar os gates existentes e acrescentar testes proporcionais. ZERO FALSE GREEN. ZERO DATA LOSS. ONE DESIGN SYSTEM. ONE ADMINISTRATIVE EXPERIENCE.

## O que cada protótipo mostra (todos com DADOS FICTÍCIOS, "LAB · Protótipo navegável")
1. `01` Cozinha, conceito inicial: cabeçalho DFL + sino + "Fechada"; botão "Simular fila"; resumo "Operação tranquila / Fila zerada" com 4 contadores (Novos, Preparo, Prontos, Em rota); filtros Todos/Novos/Em preparo; estado vazio; barra inferior (Cozinha, Agendados, …, Histórico, Gestão).
2. `02` Cozinha, versão proposta: barra inferior persistente (Cozinha, Agenda, Expedição, Histórico, Gestão); cabeçalho com data por extenso + sino + estado da loja; cartão de resumo com "Próxima abertura · 17:55" e contadores; título da seção com busca e filtro; lembretes só ganham destaque quando houver agendamento relevante; sem mensagens duplicadas de horário/estado.
3. `03` Histórico: cartões-resumo compactos (status, hora, nº do pedido, cliente, valor, canal/tipo/itens, situação do pagamento: "Pix pendente", "Pix confirmado · Não cobrar", "Cartão") com botão "Detalhes" que expande; ficha completa NÃO fica aberta permanentemente.
4. `04` Cardápio: título + "47 produtos · 29 disponíveis" + "+ Produto"; busca com filtros; abas Produtos/Categorias/Adicionais; lista compacta por categoria (miniatura, nome, preço, Disponível/Pausado, menu ⋮); "Ferramentas do catálogo" recolhidas no rodapé.
5. `05` Relatórios: começar pelas respostas (Faturamento, Pedidos, Ticket médio, Cancelamentos), depois Vendas por dia, Formas de pagamento, Mais vendidos; seletor de período no topo.
6. `06` Gestão (fim da lista) e Design System: itens Notificações/Configurações; paleta (Base #0B0E12, Superfície #141B23, Autoridade/dourado #EEC65E, Sucesso #63D5A8, Informação #78A7D9, Atenção #F08E8E); hierarquia tipográfica (título de página, de seção, informação operacional, complementar); Ação principal (dourado) x secundária (contorno). Proposta: reduzir bordas, caixas internas, gradientes, selos e botões competindo por atenção; dourado só p/ autoridade.
7. `07` Gestão como diretório de capacidades: grupos COMERCIAL (Cardápio, Campanhas, Cupons, Fidelidade), OPERAÇÃO (Loja e horários, Entregas, Relatórios, Saúde da operação), RECURSOS (Central de mídia, Mensageria, Notificações, Configurações), cada item com ícone Lucide + seta.

## Observações do Claude (sessão anterior) para quem executar
- Muita coisa já existe em produção (fila/OrderCard, seções recolhíveis, AdminChoiceSelect, fonte mínima 12px, miniaturas 47/47, Pix só em pedido ativo). Compare o protótipo com o estado REAL antes de mexer; só mude o que realmente falta.
- Os protótipos são só referência visual; os números/nomes neles são fictícios — nunca usar como dado real. Nenhum nome/endereço de cliente real em repo/PR/memória.
- Divida em PRs pequenos (um por assunto: navegação inferior, Cozinha, Histórico, Cardápio, Relatórios, Gestão, design system), cada um com testes verdes e merge conforme o checkpoint.
- Antes de começar, pedir ao proprietário a aprovação visual (o mandato está condicionado a isso) e prints atuais do painel no celular.
