# Bão Administrativo — Descoberta de Inteligência Nativa do DFL Site Admin (BA01–BA28)

Data: 2026-12-22 · Autoridade: Álefe · Coordenação: Guardian ONE · Natureza: descoberta independente antecipada, sem engenharia concorrente e sem interromper os executores Claude.
Patrimônio consultado e preservado: DNA visual MASTER ONE; DFL Site & Bão (S01–S10); mapa B01–B19 (2026-12-22); documento consolidado de 2026-12-21 (Instagram, preços/canibalização, simulação 360, lacunas, homologação condicional HML-R01–R13); prompt de links normalizados (2026-12-22); Ligeiro L01–L28 apenas nas relações transversais. Conceitos CX01–CX26 e patrimônio GPT/Claude não estavam acessíveis neste ambiente — não foram presumidos nem declarados ausentes.
Classificação de evidência por descoberta: **[OBS]** observação direta · **[DOC]** evidência documental · **[HIP]** hipótese fundamentada · **[HOM]** dependência de homologação posterior. Nenhuma funcionalidade interna do Admin é declarada ausente sem consulta.

## Bloqueio de acesso administrativo (exato)

Verificado em 2026-12-22 no Site HML (https://dfl-site-tracking-hml.vercel.app), conta fictícia musehomologacao@gmail.com autenticada: a rota **/admin existe**, mas retorna **“ACESSO NEGADO — Esta conta não possui permissão administrativa.”**; o menu da conta não exibe entrada administrativa; **/painel é 404**. Portanto **não houve observação direta de telas internas do Admin** nesta missão. Autorização que falta, para o Guardian coordenar liberação isolada: papel administrativo de homologação (somente HML, dados fictícios, revogável) para a conta fictícia — sem privilégio de produção. Enquanto isso, esta descoberta avança por evidência documental, manifestação pública observada e hipóteses explícitas, sem contornar permissões nem mutar dados.

## Tese central

O Bão administrativo não é um chatbot de gestão nem um painel de alertas: é a **camada determinística de conferência entre o que foi configurado, o que está publicado e o que o cliente realmente vê** — falando nas próprias superfícies do Admin, uma frase com motivo e uma ação, só quando há inconsistência calculável, incompletude detectável ou decisão com ganho mensurável. Quase tudo abaixo nasce de divergências já observadas na manifestação pública (duplicação de oferta, preços “de”, cupom invisível, canais divergentes, horários confusos, erro de pedidos, Assist sem cardápio): se o Admin tivesse conferido antes de publicar, o cliente nunca teria visto. Nenhuma decisão comercial, financeira ou administrativa automática é presumida: o Bão propõe com fundamento, o proprietário decide, e fatos, hipóteses e recomendações aparecem separados.

---

## Catálogo, ofertas e qualidade comercial

### BA01 · Conferência pré-publicação de ofertas duplicadas e canibalização — P0 [OBS/DOC]
- Superfície/contexto: produtos/combos/promoções, ao salvar/publicar oferta.
- Problema/oportunidade: duplicação exata observada em produção e HML — Combo Família Uai R$ 59,99 × 5 Uai + Kuat 2L (Brinde) R$ 64,99, mesma composição; base “5 Uai” em três preços; três combos a R$ 59,99 com conteúdos diferentes; Promoções competindo com campanha sazonal.
- Experiência desejada: ao salvar, o Admin mostra pares equivalentes/sobrepostos lado a lado (composição, preço, por pessoa, canal, vigência) e pergunta a intenção: diferenciar, pausar um, ou manter com justificativa registrada.
- Bão: “Esta oferta tem a mesma composição do Família Uai e custa R$ 5,00 a mais. Cliente vai ver as duas. Diferenciar ou pausar?” — nunca pausar sozinho.
- Patrimônio: HML-05, B02, diagnóstico de canibalização; regra do proprietário: família/Natal podem ser agressivos sem canibalizar.
- Dependências: composição estruturada dos combos (BA03). Aceitação: salvar oferta com composição idêntica a outra ativa gera conferência bloqueante-mas-contornável com registro; nenhuma duplicata ativa sem justificativa visível no Admin.
- Decisão do proprietário: destino da duplicata atual e regra de convivência entre seções.

### BA02 · Preço “de”, economia e por-pessoa calculados, nunca digitados — P0 [OBS]
- Superfície: formulário de oferta/combo. Evidência: preços “de” inconsistentes com a soma avulsa para cima e para baixo (Família Uai “de” R$ 82,00 × soma R$ 75,00; 4 Armaria “de” R$ 72,00 × soma R$ 76,00; duplicata sem “de”; Apruma R$ 79,98).
- Experiência: “de”, % e “Economize” derivados da soma dos itens na data de vigência; custo por lanche/pessoa exibido na edição e prévia do card exatamente como o cliente vê (B02).
- Bão: ao divergir, “O ‘de’ digitado (R$ 82,00) é maior que a soma dos itens (R$ 75,00). Usar a soma?”; alerta de preço quebrado (R$ 79,98) como escolha consciente, não acidente.
- Aceitação: nenhum “de” manual divergente da soma sem aviso e registro; prévia pública fiel no formulário. Sem decisão automática de preço.

### BA03 · Composição estruturada como fonte única (serve X, ingredientes, bebida) — P0 [OBS/DOC]
- Superfície: produtos/combos/adicionais. Evidência: composição atrás de “Ver composição”, sem “serve X pessoas”, bebida chamada “BRINDE” mas cobrada na diferença, nomes internos (“Burger Trem”), ingredientes divergentes card × página × modal (Trem ovo/catupiry; Peleja mussarela/cheddar/salada), descrições sem espaços.
- Experiência: combo montado por itens estruturados (quantidade, bebida, serve X calculado e editável); ingredientes do produto numa fonte só alimentando card, página, modal, busca por restrição (B03) e exclusões (B08).
- Bão: completude guiada — “Falta serve quantos; pela composição são 5 lanches + 2L, sugerido: serve 5”; “ingrediente citado na descrição mas não na lista estruturada”.
- Aceitação: card/página/modal/busca exibem a mesma composição; todo combo ativo tem serve X e bebida explícita (inclusa ou não). Dependência: modelo de dados do executor [HOM].

### BA04 · Qualidade e completude do catálogo como fila de trabalho — P1 [OBS/HIP]
- Superfície: lista de produtos/categorias. Evidência pública: descrições cortadas, foto parecida entre lanches, Bão sem molho verde (exceção não explicada), Fanta 1L como sugestão em quase tudo, sugestões desproporcionais (combo R$ 64,99 para lanche de R$ 11–12).
- Experiência: selo de qualidade por item (foto, descrição vendável, ingredientes, serve/peso, alergênicos quando aplicável, sugestões proporcionais) e fila ordenada por impacto (mais visto/vendido primeiro).
- Bão: “3 itens sem serve X, 2 com descrição divergente do modal, 1 sugestão maior que o item” — agrupado, dispensável, sem virar ruído permanente (B19).
- Aceitação: nenhum item ativo sem os campos mínimos definidos pelo proprietário; sugestões nunca acima de um múltiplo configurável do item sem justificativa.

### BA05 · Adicionais e personalização com regra comercial visível — P1 [OBS/DOC]
- Superfície: adicionais/ingredientes/personalização. Evidência: mesmos 8 adicionais em todos os lanches, sem “quero sem”, personalização de combo só “em todos”, item personalizado não editável no carrinho, equivalência modal × combo sem aviso (B07).
- Experiência: adicionais por categoria/produto com preço e disponibilidade; exclusões estruturadas gerenciáveis; regra “por unidade × em todos” explícita por combo; prévia de como a personalização aparece na cozinha/Entregas.
- Bão: detectar adicional que torna o item mais caro que o vizinho completo e sugerir revisão de preço/regra — decisão humana; avisar adicional sem venda/estoque [HIP].
- Aceitação: exclusão estruturada configurável por ingrediente; preço de adicional único por contexto, sem divergência entre modais.

### BA06 · Campanha sazonal com vigência, teto e não-canibalização — P1 [DOC/OBS]
- Superfície: promoções/campanhas. Evidência: seção Natal com 9 ofertas sem validade/condições visíveis, agendamento aceito antes da decisão do proprietário, busca “natal” = 0.
- Experiência: campanha como objeto (nome, vigência, canais, ofertas, teto de desconto, regra de acúmulo, página/rota própria quando aprovada) com prévia pública e desligamento programado.
- Bão: antes de ativar, simular sobreposição com ofertas permanentes e cupons: “3 ofertas da campanha são o mesmo combo permanente mais barato; 1 compete com Promoções”.
- Aceitação: campanha ativa sempre com vigência e condições visíveis ao cliente; nada sazonal publicado sem decisão registrada do proprietário (regra vigente do Natal).

## Horários, canais e disponibilidade

### BA07 · Horários como verdade única com exceções e feriados — P0 [OBS/DOC]
- Superfície: configurações de funcionamento. Evidência: abertura anunciada 17:55 × primeiro agendável 19:30; sem grade semanal pública; agendamento 24–27/12 aceito com abertura no Natal indecisa; bio sem horário por falta de confirmação.
- Experiência: grade semanal + exceções/feriados + abertura/fechamento manual com motivo e expiração; prévia simultânea de todas as manifestações (vitrine, menu, rodapé, bio sugerida, agendamento, Assist).
- Bão: divergência config × público em tempo real — “Agendamento abre 19:30 mas a vitrine anuncia 17:55”; “feriado em 2 dias sem exceção cadastrada e agendamento aberto”.
- Aceitação: um único horário alimenta todas as superfícies; exceção futura bloqueia agendamento incompatível. Decisão do proprietário: dias/horários oficiais e Natal.

### BA08 · Canais oficiais e links normalizados sob conferência — P0 [OBS]
- Superfície: canais/disponibilidade. Evidência 22/12: bio com HTTP (corrigido para HTTPS), iFood duplicado via bit.ly, rotas /insta /pedir /whats /ifood /natal 404, [trecho retirado nesta cópia pública: pendência de configuração de um canal social, tratada com o proprietário], divergências históricas de WhatsApp/Instagram entre bio, menu e rodapé.
- Experiência: registro único de canais oficiais (site, /pedir, /insta, WhatsApp da loja, Instagram, iFood, 99Food, Keeta, Maps) com destino, título, onde aparece e última verificação; sem encurtador externo, por decisão do proprietário.
- Bão: verificação periódica e na edição — “link oficial usa encurtador”, “rota /pedir retorna 404”, “canal exibido no rodapé difere do registrado”; nunca trocar destino sozinho.
- Aceitação: zero link oficial em HTTP/encurtador; cada canal com dono e verificação datada. Decisão: qual iFood fica; diferença 99Food Normal × Premium.

### BA09 · Disponibilidade e ruptura sem mentir para o cliente — P1 [HIP/HOM]
- Superfície: produtos/bebidas/estoque leve. Sem observação interna; relação com L16 (ruptura projetada) no Entregas.
- Experiência: pausar item/adicional/bebida com motivo e retorno previsto; substituto sugerido ao cliente em vez de sumiço silencioso; combo com componente indisponível sinalizado antes da publicação.
- Bão: “Kuat 2L indisponível afeta 6 combos ativos; publicar assim esconde todos ou troca a bebida?” — opções, não decisão automática.
- Aceitação: nenhum combo ativo com componente indisponível sem tratamento explícito visível ao cliente.

## Cupons, campanhas e atribuição

### BA10 · Cupom com ciclo de vida e visibilidade garantida — P0 [OBS/DOC]
- Superfície: cupons. Evidência: BEMVINDO10 válido mas invisível em home/carrinho/checkout etapa 1 e busca = 0; HML com 5 cupons fictícios não verificáveis por bloqueio de gates.
- Experiência: cupom como objeto (código, benefício, vigência, elegibilidade, limites por cliente/pedido, acúmulo, onde é divulgado) com prévia de cada superfície de divulgação (story, /insta, banner, campo no carrinho).
- Bão: “cupom ativo sem nenhuma superfície de divulgação” e “campo de cupom não aparece antes dos dados pessoais” como inconsistências pré-publicação; simulação de acúmulo com campanha (BA06) antes de ativar.
- Aceitação: cupom ativo sempre encontrável pelo caminho divulgado; regra de acúmulo explícita e testável em HML. Decisão: acúmulo BEMVINDO10 × combos.

### BA11 · Atribuição de origem e links comerciais mensuráveis — P1 [DOC/HIP]
- Superfície: campanhas/links. Evidência: 69 bio link taps (55 site, 9+4 iFood) sem rota de origem; proposta /insta /pedir com contagem aprovada como conceito.
- Experiência: cada link comercial com origem, cliques, pedidos e conversão na mesma tela da campanha; QR/story/DM gerados a partir do registro de canais (BA08).
- Bão: explicar variação com fundamento — “cliques do Instagram subiram, pedidos não: conferir cupom visível e horário” — hipótese rotulada, nunca causalidade inventada.
- Aceitação: pedido registra origem quando houver; relatório por rota sem terceiros. Dependência: implementação das rotas.

### BA12 · Mensagem que responde com link de pedidos, governada — P1 [DOC]
- Superfície: mensageria/automações. Pedido do proprietário (22/12): quem manda mensagem recebe link de pedidos; prompt de links já inclui boas-vindas/FAQ/respostas rápidas.
- Experiência: modelos aprovados por canal (Instagram, WhatsApp comercial) com variáveis (link /pedir ou /insta, horário, status da loja), saída para humano, janela de atendimento e registro do que foi enviado.
- Bão: sugerir resposta contextual ao operador (fechado → agendamento; dúvida de preço → item certo), sem enviar sozinho e sem disparo em massa; detectar modelo com link velho/encurtador (BA08).
- Aceitação: nenhum modelo ativo com link não normalizado; automação sempre identificável e interrompível. Relação: BM01–BM12 (mensageria Entregas), L23.

## Pedidos, exceções e operação

### BA13 · Central de atenção operacional, não lista de pedidos — P0 [OBS/HIP]
- Superfície: dashboard/pedidos. Evidência pública: card recorrente “Não conseguimos atualizar seus pedidos agora” (HML-R04) e Meus pedidos em erro para a conta fictícia; operação real não observada.
- Experiência: primeira tela responde “o que precisa de mim agora?” — pedidos parados por idade no estado, pagamento pendente, exceção de endereço, falha de sincronização — ordenado por risco, com o resto em progressive disclosure.
- Bão: triagem determinística estilo L01/L02: idade no estado, valor, canal e promessa ao cliente compõem a ordem, com motivo visível (“parado há 18 min em preparo”).
- Aceitação: exceção crítica nunca abaixo da dobra; estado vazio diz “nada exige atenção” com última verificação. [HOM] para validar com pedidos fictícios.

### BA14 · Exceção de pedido com prévia de consequências — P1 [HIP]
- Superfície: detalhe do pedido. Relações: L03 (nova tentativa em duas trilhas), EN de Entregas, B13 (verdade única pós-compra).
- Experiência: cancelar, editar, reembolsar, trocar canal ou reagendar mostram antes o efeito em cliente, Entregas, Finance, fidelidade e mensagens — sem duplicar cobrança/pontos/evento.
- Bão: “Cancelar devolve 59 pontos e avisa o cliente; motoboy já saiu — confirmar mesmo assim?” Fato e consequência separados.
- Aceitação: nenhuma ação destrutiva sem prévia e registro de quem/quando/por quê.

### BA15 · Falha explicada em linguagem humana com próximo passo — P1 [OBS]
- Superfície: diagnósticos/erros. Evidência: erro de pedidos sem código/suporte, Assist “Não consegui atualizar o cardápio agora” com busca desabilitada (HML-10), /hml UNAUTHORIZED sem motivo acionável (HML-R03).
- Experiência: todo erro administrativo diz o que falhou, desde quando, o que continua funcionando, impacto no cliente e próximo passo/dono.
- Bão: interpretar a falha a partir de sinais reais (fonte do cardápio, permissão, sincronização) sem inventar causa; agrupar recorrências em incidente único.
- Aceitação: zero erro genérico sem código, contexto e ação; relação direta com L21/L25.

### BA16 · Dashboard que explica variação, não só exibe número — P1 [HIP/DOC]
- Superfície: dashboard/relatórios. Contexto: insights do Instagram já mostram queda de views e concentração em stories; site é canal principal da bio.
- Experiência: indicadores com comparação justa (mesmo dia da semana, loja aberta/fechada, campanha ativa), origem, ticket, recompra, cupom e canal — cada número com “por que mudou” fundamentado ou “sem explicação suficiente”.
- Bão: narrativa curta e auditável dos 3 movimentos relevantes do dia, com link para a evidência; silêncio quando variação é ruído.
- Aceitação: nenhum indicador sem período, base de comparação e fonte; hipótese sempre rotulada.

## Clientes, fidelidade e relacionamento

### BA17 · Cliente como relação, não cadastro — P1 [DOC/HIP]
- Superfície: clientes/histórico. Relações: B15/B16 (memória consentida, recompra), L22 (memória de endereço com proveniência), EN de relacionamento.
- Experiência: histórico de pedidos, preferências consentidas, restrições, canais e consentimentos numa visão só; deduplicação assistida com revisão explícita, sem fundir pessoas diferentes.
- Bão: “dois cadastros com mesmo WhatsApp e endereços distintos — revisar?”; sugerir recompra/variação ao operador, nunca disparar sozinho.
- Aceitação: preferência só com consentimento registrado; fusão sempre reversível e auditada.

### BA18 · Fidelidade governada no ponto de decisão — P1 [OBS]
- Superfície: fidelidade/benefícios. Evidência: regra clara (1 ponto/real, 100 = R$ 10,00, resgate ≥ R$ 25,00) escondida da decisão (B14); conta HML com 0/0 sem vínculo ao cenário.
- Experiência: regras, saldo, expiração, custo do benefício e simulação de mudança (“se o resgate cair para R$ 20, quantos clientes destravam?”) antes de publicar.
- Bão: alertar benefício que nunca é atingido ou que corrói margem de combo já agressivo (BA01/BA06); mostrar progresso ao cliente no gasto.
- Aceitação: mudança de regra com simulação e vigência; nenhum ponto criado/destruído sem evento rastreável. Decisão: parâmetros econômicos são do proprietário.

### BA19 · Notificações proporcionais e central única — P2 [HIP]
- Superfície: notificações/atenção. Relações: BA13, L23, BM de mensageria.
- Experiência: uma central com severidade, dono, silenciar por contexto (turno, campanha) e histórico; push só para exceção com prazo.
- Bão: agrupar e resumir (“4 avisos viram 1: cardápio desatualizado afeta busca e Assist”), aprender com dispensa sem esconder crítico.
- Aceitação: nenhum alerta repetido sem mudança de estado; crítico nunca silenciável por engano.

## Configurações, permissões e integrações

### BA20 · Permissões por papel com homologação isolada — P0 [OBS]
- Superfície: configurações/permissões. Evidência: /admin existe e nega a conta fictícia; /hml UNAUTHORIZED; gates 3/4 pendentes por falta de identificação/candidata.
- Experiência: papéis mínimos (proprietário, operação, catálogo, leitura/HML) com escopo por ambiente, expiração e auditoria; conta de homologação sem nenhum privilégio produtivo.
- Bão: “esta conta pode alterar preço em produção” como risco visível; sugerir rebaixamento de papel ocioso — decisão humana.
- Aceitação: matriz de permissões consultável; HML e produção com credenciais e papéis separados. Dependência imediata: liberação isolada para a conta fictícia.

### BA21 · Identidade do ambiente e da candidata em toda superfície — P0 [OBS]
- Superfície: Admin/HML/diagnósticos. Evidência: HML-R01/R02 (sem marca HML nem candidata ba41cdc7085d), Sobre dizendo “Site oficial…”.
- Experiência: banner persistente de ambiente, candidata/build, tenant e fonte de dados no Admin e nas telas públicas de HML; produção sem ruído equivalente.
- Bão: divergência entre candidata declarada e build servido vira bloqueio de homologação, não detalhe visual.
- Aceitação: qualquer captura de tela identifica ambiente e candidata sem ambiguidade.

### BA22 · Integrações Site × Entregas × Finance com saúde visível — P1 [DOC/HIP]
- Superfície: integrações/diagnósticos. Relações: L21/L24/L28 (sincronização, divergência, envelope Bão↔Ligeiro), gates Entregas bloqueados por credenciais/allowlist.
- Experiência: mapa de integrações com último evento, fila, erro e dono; pedido do Site rastreável até Entregas/Finance sem expor dado desnecessário.
- Bão: diagnóstico guiado de divergência (“pedido pago no Site, ausente no Entregas há 6 min; último evento X”) com próximo passo seguro, sem reprocessar sozinho.
- Aceitação: nenhum pedido “sumido” sem trilha; reprocessamento idempotente e registrado. [HOM] transversal.

### BA23 · Configuração com prévia pública e histórico de mudança — P1 [OBS/HIP]
- Superfície: configurações gerais. Evidência: divergências config × público em horários, canais, cupom e ofertas.
- Experiência: toda configuração comercial salva com prévia do cliente, vigência, autor e desfazer; mudanças sensíveis (preço, horário, canal) com confirmação proporcional.
- Bão: diff em linguagem humana — “isto muda o rodapé, a bio sugerida e o agendamento” — antes de confirmar.
- Aceitação: nenhuma mudança comercial sem prévia e histórico; rollback em um passo.

## Busca, formulários e excelência visual

### BA24 · Busca administrativa por intenção e entidade — P2 [HIP/DOC]
- Superfície: busca/navegação do Admin. Relações: B03/B17 (intenção), EN18/L02 (integridade e triagem).
- Experiência: buscar produto, combo, cupom, cliente, pedido e configuração numa porta só, com motivo do resultado e filtros explicados (B04).
- Bão: “cupons ativos sem divulgação” como busca salva inteligente; typo e sinônimo resolvidos deterministicamente.
- Aceitação: entidade encontrada pelo nome, código ou característica; resultado vazio oferece afrouxar filtro.

### BA25 · Formulário que previne erro antes de salvar — P1 [OBS/HIP]
- Superfície: formulários/estados vazios. Relações: L26, BA02/BA03/BA07.
- Experiência: validação no campo com consequência pública (“este preço aparece no card e no modal”), rascunho recuperável, estado vazio que ensina o próximo passo com exemplo real da loja.
- Bão: completar o óbvio com fundamento (serve X pela composição, “de” pela soma) sempre editável e marcado como sugestão.
- Aceitação: erro descoberto no salvar é defeito; rascunho nunca perdido em navegação.

### BA26 · DNA Master aplicado ao Admin: densidade com hierarquia — P1 [DOC]
- Superfície: transversal visual. Base: dark premium, densidade compacta, Lucide, cores semânticas, ação principal inequívoca, sem caixas dentro de caixas, sem truncamento, fonte mínima e contraste — referências conceituais, paleta a reconciliar com tokens.
- Experiência: Admin denso para operar rápido, mas com uma decisão por dobra; componentes compartilhados entre pedidos, catálogo e campanhas; personalização contextual sem virar tema livre.
- Bão visual: manifestar-se dentro do componente (linha de conferência, selo com motivo), nunca como card flutuante redundante ou mascote interrompendo.
- Aceitação: mesma ação com mesmo componente em todas as seções; alvo de toque, foco e contraste medidos, não presumidos. [HOM] visual após acesso.

### BA27 · Progressive disclosure e fim das redundâncias — P2 [OBS/DOC]
- Superfície: navegação/seções. Evidência pública: ofertas ditas três vezes, modal × página completa, busca × Assist; risco equivalente no Admin [HIP].
- Experiência: resumo operacional primeiro, detalhe sob demanda; uma fonte por fato (horário, canal, preço, regra) referenciada, nunca redigitada.
- Bão: apontar duplicidade de superfície (“esta lista repete a central de atenção”) como oportunidade de simplificação, sem remover por conta própria.
- Aceitação: nenhum fato comercial editável em dois lugares.

### BA28 · Trabalho repetitivo eliminado com segurança — P2 [HIP]
- Superfície: transversal operacional. Relações: B19, L15/L19, BA12.
- Experiência: modelos, duplicar campanha com revisão, importar/atualizar em lote com prévia de diff, fechamento de turno guiado por dependências.
- Bão: preparar o lote e mostrar exceções; humano confirma; lote nunca publica direto nem mistura produção/HML.
- Aceitação: toda automação com prévia, registro e desfazer; ganho de tempo medido, não prometido.

---

## Prioridades e dependências

- **P0:** BA01 duplicação/canibalização · BA02 preço calculado · BA03 composição fonte única · BA07 horários verdade única · BA08 canais/links conferidos · BA10 cupom visível · BA13 central de atenção · BA20 permissões/HML · BA21 identidade ambiente/candidata.
- **P1:** BA04, BA05, BA06, BA09, BA11, BA12, BA14, BA15, BA16, BA17, BA18, BA22, BA23, BA25, BA26.
- **P2:** BA19, BA24, BA27, BA28.
- Dependência-raiz: acesso administrativo HML isolado (BA20/BA21) para transformar hipóteses em observação direta e homologar critérios; composição estruturada (BA03) destrava BA01/BA02/BA05/BA09; registro de canais (BA08) destrava BA11/BA12.

## Decisões do proprietário (não presumidas)

Destino da oferta duplicada e convivência entre seções · dias/horários oficiais e abertura/horário de Natal · qual iFood fica e diferença 99Food Normal × Premium · acúmulo do BEMVINDO10 · parâmetros econômicos da fidelidade · papéis administrativos e liberação HML da conta fictícia · qualquer preço, campanha ou automação sugerida pelo Bão.

## Novas missões de descoberta sugeridas

1. **Admin ao vivo pós-liberação HML:** percorrer telas internas somente-leitura e converter BA [HIP] em [OBS], sem repetir esta descoberta.
2. **Finance × Site:** onde dinheiro, Pix, troco e acerto aparecem para o operador do Site, em relação com L11–L15/L17.
3. **Cozinha/preparo no Site:** fila, checklist e promessa de tempo antes do Entregas (relação L07/L10).
4. **Estoque leve do Site:** ruptura de bebida/adicional e impacto em combos (BA09 × L16).
5. **Relacionamento pós-compra:** avaliação, recompra e consentimento com histórico real anonimizado (BA17 × B16).
6. **Acessibilidade e dispositivos do Admin:** desktop/tablet/celular, teclado, contraste e fonte mínima medidos (BA26).

## Limitações explícitas

Sem acesso interno ao Admin nesta missão: nenhuma tela administrativa foi observada, nenhum dado real acessado, nenhuma mutação executada. Descobertas [HIP]/[HOM] exigem validação após liberação isolada e com dados fictícios. A versão pública/HML pode estar defasada frente ao código dos executores; nada aqui aprova ou reprova a engenharia vigente. CX01–CX26 e patrimônio GPT/Claude não acessíveis neste ambiente não foram inventados.

ZERO KNOWLEDGE LOSS. ZERO FALSE GREEN. LEVEL UP — NEVER DOWN.
