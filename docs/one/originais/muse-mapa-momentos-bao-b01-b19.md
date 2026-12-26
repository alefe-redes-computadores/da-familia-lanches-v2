# Bão — Mapa de Momentos Contextuais (descoberta exploratória)

Data: 2026-12-22 (~11:02–11:08 America/Sao_Paulo, mobile) · Ambiente: DFL Site HML (https://dfl-site-tracking-hml.vercel.app), conta fictícia autenticada, sacola vazia do início ao fim.
Natureza: investigação exploratória independente, somente leitura. **Não é homologação, não repete a auditoria anterior, não aprova nem reprova a engenharia vigente** — a versão publicada pode estar defasada frente ao código do Claude e foi usada só como instrumento de exploração. Nenhum pedido, cupom, pagamento, mensagem ou alteração; sem produção/admin/Finance/Entregas.
Convenção: [CONFIRMADO] observado nesta sessão · [HIPÓTESE] cenário não acessível sem escrita. Preços são os exibidos nesta sessão.

## Tese central

O DFL já tem quase todas as peças de um Bão inteligente — busca, ofertas com economia calculada, "Vistos por você", DFL Assist com chips de intenção e refinamento por pessoas/orçamento, fidelidade com regra clara, sacola, pedidos, PWA — mas elas não conversam entre si: a busca não entende o que o Assist entende; o modal de personalização não conhece os combos; a fidelidade não aparece onde a decisão de gastar acontece; "vistos" não lembra a configuração abandonada. **A maior oportunidade não é um chat novo: é costurar contexto existente nos componentes atuais, falando pouco e só quando há ganho calculável.** Quase tudo abaixo é determinístico (regra + dado já exibido), sem IA generativa. O Bão não precisa ser um personagem que fala mais; precisa ser o contexto que já existe, no componente certo, com a conta feita — e calado no resto do tempo.

## Antes da compra

### B01 · Entrada/vitrine contextual — P0 [CONFIRMADO]
- Tela/momento: topo da home, chegada (indecisão máxima). Selo "ABERTO AGORA", busca, categorias, card de acompanhamento com erro, carrossel de ofertas, banner PWA, "Vistos por você".
- Contexto disponível: loja aberta às 11h de terça, conta logada, sacola vazia, itens vistos, fidelidade, nenhum pedido visível.
- Hoje: "O que vamos pedir hoje?" genérico + 6 ofertas sem critério explicado + card "Não conseguimos atualizar seus pedidos agora" na primeira dobra de quem nem tem pedido.
- Bão: hero vira decisão assistida mínima — "Aberto agora. Pra 1 pessoa, o Bão sai R$ 11,00; pra família, o Combo Família Uai (5 Uai + Kuat 2L) sai R$ 59,99 — R$ 12,00 por pessoa." Rebaixar/ocultar o card de acompanhamento sem pedido conhecido.
- Absorve: hero + card de acompanhamento. Fala só na chegada/mudança de estado; silencia em retornos e após o primeiro toque. Ação: atalhos "Só pra mim" / "Pra família" filtrando a vitrine. Determinístico.

### B02 · Ofertas traduzidas por pessoa — P0 [CONFIRMADO]
- Tela: carrossel "Ofertas da Família" (6). Composição no nome, preço antigo/novo e "Economize R$ X" já calculados; nada de custo por pessoa, serve quantos, validade ou estoque.
- Bão: selo vira decisão — "Combo 7 Uai R$ 69,99 = R$ 10,00 por lanche" vs "Combo 4 Uai R$ 41,99 = R$ 10,50 por lanche — o de 7 sai mais barato por pessoa"; validade só se houver dado ("vale hoje"), nunca urgência inventada.
- Absorve: card de oferta (linha "Economize" ganha por-pessoa). Ordenar por custo por pessoa quando o cliente indicar nº de pessoas. Determinístico (divisão).
- Evidência: 4 Uai R$ 52,00→41,99 (-19%); Família Uai R$ 82,00→59,99 (-27%); 7 Uai R$ 90,00→69,99 (-22%); Bitela R$ 105,00→72,99 (-30%); Apruma R$ 110,00→79,98 (-27%).

### B03 · Busca por intenção (porta única) — P0 [CONFIRMADO, testes reais]
- Testes: "barato pra 4 pessoas" → 0; "x salda" (typo) → 0; "sem bacon" → 0; prefixo "ba" → autocomplete funciona. Estado vazio educado com atalhos, mas devolve o problema ao cliente.
- Contexto disponível: catálogo com ingredientes nas descrições (Bão = pão, hambúrguer, alface, tomate, presunto e mussarela — sem bacon), preços, categorias; e o Assist já tem o vocabulário de intenção (chips, pessoas/orçamento), só não está ligado à busca.
- Bão: "sem bacon" retorna Bão (R$ 11,00) e bebidas explicando "sem bacon na descrição"; "barato pra 4" retorna Família Tradicional (4 Trem + Kuat 2L, R$ 59,99) e 4 Uai (R$ 41,99) com custo por pessoa; "x salda" sugere "lanche com salada? Bão, Uai e Trem têm alface e tomate."
- Absorve: campo de busca + estado vazio. Fala no resultado com o motivo em uma linha; busca por nome exato continua direta, sem comentário. Determinístico (dicionário + ingredientes + preço); IA só para frase livre rara, não é pré-requisito.

### B04 · Filtros que se explicam — P2 [CONFIRMADO]
- Categoria + busca simultâneos sem explicação (ex.: "10 resultados" sem itens na dobra). Bão: linha de contexto persistente "Mostrando Promoções · busca 'ba' · limpar tudo" e, se zerar, oferecer afrouxar um filtro. Absorve: barra de categorias. Fala só com dois filtros ou vazio. Determinístico.

### B05 · Cards comparativos — P1 [CONFIRMADO]
- Cards de Promoções (3), Combos (4), Tradicionais (7), Artesanais (3), Bebidas (10); escada clara de preços (Bão 11 → Uai 13 → Trem 14 → Cadim 17 → Armaria 18 → Bitela 22 → Apruma 25; Peleja 26 → Tudibom 28,50 → Custoso 31), mas o cliente lê 7 descrições para entender vizinhos; "Sugestão da casa" sem motivo.
- Bão: microcopy de diferença — "+R$ 2,00 que o Bão e já vem com bacon e milho" (Uai), "o mais completo dos tradicionais" (Apruma), selo com motivo ("Sugestão da casa: serve 2 com bebida", Casal Tradicional R$ 34,99). Absorve: descrição do card. Determinístico (diff de ingredientes/preço).

### B06 · Bebida por litro — P2 [CONFIRMADO]
- Coca 200ml R$ 4,00 (R$ 20/L), 310ml R$ 5,50 (~R$ 17,70/L), 1L R$ 9,00, 2L R$ 13,00 (R$ 6,50/L), Kuat 2L R$ 10,00 (R$ 5,00/L), Fanta 1L R$ 8,00 — sem tradução; modal de bebida genérico.
- Bão: "Pra dividir, a 2L sai R$ 6,50 o litro — menos da metade da latinha"; com combo com bebida na sacola [HIPÓTESE], silenciar ou avisar duplicidade. Absorve: card/modal da bebida. Determinístico.

## Durante a compra

### B07 · Modal que conhece o cardápio (equivalência) — P0 [CONFIRMADO, simulação sem confirmar]
- Modal do Bão (R$ 11,00): Bão + filé de frango + hambúrguer artesanal = R$ 24,98 — a R$ 0,02 do Apruma (R$ 25,00, completo) e acima do Bitela (R$ 22,00). Quantidade 4 = R$ 99,92, sem aviso de que o Família Artesanal (4 Peleja + Kuat 2L) custa R$ 84,99 e o Família Uai R$ 59,99. Hoje o total sobe em silêncio; o modal é uma ilha.
- Bão: linha sob o total só ao cruzar limiar — "Nesse valor, o Apruma (R$ 25,00) já vem completo. Quer comparar?"; em qtd. ≥3–4, "Pra 4 pessoas, o Família Artesanal sai R$ 84,99 com bebida — R$ 14,93 a menos que 4 Bão assim."
- Absorve: rodapé do modal, sem bloquear a escolha ("Ver o Apruma" / "Manter o meu"). Silencia em personalização comum — aqui, calado é inteligente. Determinístico. **Momento de maior valor observado.**

### B08 · Exclusões estruturadas — P1 [CONFIRMADO]
- Adicionais estruturados existem; exclusões ("sem bacon/milho") e lista de ingredientes no modal, não — restrição só no campo livre "Observação", recolhido.
- Bão: ingredientes da descrição viram chips "tirar: bacon / milho / alface…" que preenchem a observação ("Sem bacon, sem milho"); lembrar restrição recorrente [HIPÓTESE]; destacar se o cliente buscou "sem X" antes (contexto hoje descartado). Absorve: área de observação. Para alergia, declarar limite ("confirme com a loja"), nunca prometer. Determinístico.

### B09 · Resgate da configuração abandonada — P1 [CONFIRMADO]
- Fechar o modal configurado (adicionais + qtd. 4) sem confirmar: nada é lembrado; "Vistos por você" mostra só "Bão R$ 11,00".
- Bão: vistos guardam a intenção — "Bão do seu jeito (com filé + artesanal) — R$ 24,98 · continuar de onde parou", reabrindo o modal como estava. Absorve: "Vistos por você" (capacidade pouco aproveitada). Fala uma vez no retorno; silencia se já adicionou equivalente ou dispensou. Determinístico (estado local).

### B10 · Complete por lacuna + fim da página duplicada — P1 [CONFIRMADO]
- /ofertas-da-familia/familia-uai (R$ 59,99): composição expansível, compartilhar, "Complete do seu jeito" sugerindo outro combo família/casal apesar do Kuat 2L incluso; modal e página completa duplicam a decisão.
- Bão: complete por lacuna real — "Já vem Kuat 2L pra todo mundo; falta só se alguém quiser suco (Del Valle 450ml, R$ 5,00)" + custo por pessoa no topo. Simplificação: um único modal rico com compartilhar dentro; URL continua para compartilhamento, sem ser outro fluxo. Determinístico (composição).

### B11 · Sacola vazia propositiva — P2 [CONFIRMADO]
- Estado vazio correto e genérico, ignorando vistos/ofertas/fidelidade. Bão: "Você estava de olho no Combo Família Uai (R$ 59,99). Começar por ele ou prefere algo só pra você, tipo o Bão (R$ 11,00)?" Absorve: estado vazio. Silencia na primeira visita sem histórico. Determinístico.

### B12 · Checkout/entrega/agendamento/pagamento assistidos — P1 [HIPÓTESE, validar com escrita]
- Não observável sem adicionar item (proibido). Confirmado por textos: Pix, retirada e acompanhamento mencionados; resgate de fidelidade a partir de R$ 25,00.
- Momentos prováveis: traduzir total em por-pessoa e avisar proximidade de resgate/oferta melhor; retirada mais rápida/barata dita com dado real, sem empurrar; agendamento sugerido só perto do fechamento/pico; Pix com instrução de 1 linha, sem conversa durante pagamento. Absorve: resumo do checkout e seletor entrega/retirada. Determinístico.

## Depois da compra

### B13 · Verdade única de pedidos — P1 [CONFIRMADO]
- Menu promete "pedir de novo", Meus pedidos vazio, home com card de acompanhamento indisponível: três mensagens para o mesmo fato. Bão: sem pedidos, menu diz "Seu primeiro pedido" e home não mostra card; com pedido em andamento, o card vira pós-compra ("Seu pedido está sendo preparado; retirada na Rua Lázaro Martins Marciel, 164") [HIPÓTESE de estados]. Absorve: card + menu + estado vazio. Fala em mudança de status. Determinístico.

### B14 · Fidelidade no ponto de gasto — P1 [CONFIRMADO]
- Regra exibida: 1 ponto por real, 100 pontos = R$ 10,00, resgate a partir de R$ 25,00 — mas só aparece abrindo a fidelidade.
- Bão: microcopy no gasto — no Família Uai, "Esse combo rende ~59 pontos; faltariam ~41 para R$ 10,00 de desconto" (arredondamento a confirmar); na sacola, "Faltam R$ X para poder usar seus pontos". Absorve: rodapé do modal e resumo da sacola; tela de fidelidade vira extrato. Fala quando o progresso é relevante; silencia em compras pequenas longe da meta. Determinístico.

### B15 · Conta como memória consentida — P2 [CONFIRMADO]
- Minha conta sem preferências; WhatsApp inconsistente entre telas ("não informado" vs "informado/não verificado"). Bão: restrições, tamanho usual e bebida preferida coletados no uso (B08), não em formulário; um único estado de WhatsApp explicado uma vez. Pedir preferência só após uso repetido; nunca pedir dado sem benefício imediato. Determinístico, com consentimento claro.

### B16 · Pós-entrega e recompra — P1 [HIPÓTESE, sem pedido real]
- Com histórico: recompra em 1 toque com configuração exata ("o de sempre: Bão sem milho + Coca 310ml Zero, R$ 16,50"), variação inteligente ("hoje o Combo 4 Uai está R$ 41,99, menos que 4 Uai avulsos, R$ 52,00"), avaliação de 1 toque que alimenta preferência. Fundir Meus pedidos + vistos + favorito em "Seus favoritos/do seu jeito". Falar no máximo 1× no horário típico; fora de contexto, silêncio. Determinístico.

## Componentes transversais

### B17 · Fundir busca + DFL Assist — P0 [CONFIRMADO]
- Assist tem campo, chips de intenção (incl. "Sem bacon"), refinamento pessoas (padrão 2)/orçamento, ajuda e outras ações — mas vive atrás do botão Ajuda, enquanto a busca não sabe intenção. Nesta sessão o Assist retornou erro de atualização do cardápio para "combo para quatro até R$ 60" e chip "Sem bacon" (estrutura e vocabulário observados; sugestões finais não avaliadas).
- Bão: uma porta só — busca aceita intenção (B03), refinamento vira chips editáveis sob a busca ("4 pessoas · até R$ 60 · sem bacon"), Assist restante vira ajuda de verdade (como pedir, retirada, Pix, fidelidade) com respostas curtas e ação. **Eliminar a duplicidade é a inteligência.** Determinístico; IA generativa desnecessária para os casos observados. Destrava B01, B03, B04.

### B18 · PWA e canais com timing — P3 [CONFIRMADO]
- Banner "Da Família no seu celular" compete com ofertas/vistos na primeira dobra; rodapé com endereço, WhatsApp, Instagram, Como chegar, iFood/99Food/Keeta, Termos/Privacidade.
- Bão: convite PWA só após sinal de valor (2ª visita, pedido, acompanhamento) com benefício concreto; nos canais externos, ponte honesta ("pedindo por aqui, você junta pontos") sem disparar mensagem. Absorve: banner e rodapé. Determinístico.

### B19 · Silêncio, simplificação e confiança (regra transversal)
- Eliminar interação onde isso é a inteligência: fundir busca+Assist (B17), modal+página completa (B10), vistos+favoritos+recompra (B09/B16); aposentar card de acompanhamento sem pedido (B13); "Ver todas (6)" + categoria Promoções + seção Promoções dizem o mesmo três vezes — uma vitrine de ofertas basta, ordenada por pessoa/orçamento.
- Regras de fala: só com ganho calculável ou risco evitável; uma frase + uma ação; sempre o motivo ("porque…"); nunca inventar prazo, estoque, tempo de preparo ou promessa de alergia; dispensar uma vez = silêncio na visita. Auditável e determinístico — IA generativa não é necessária para nenhum P0/P1; papel futuro estreito (frase livre rara, resumir avaliações), sempre com números vindos de regra, nunca do modelo.

## Capacidades existentes pouco aproveitadas

Ingredientes nas descrições (restrição/exclusões) · economia já calculada (falta por pessoa) · composição dos combos (complete por lacuna) · refinamento pessoas/orçamento do Assist (ligar à busca) · "Vistos por você" (guardar configuração) · regra de fidelidade clara (mostrar no gasto) · coração de favorito (fundir com vistos/recompra) · compartilhar (decisão em grupo com custo por pessoa no texto [HIPÓTESE], sem enviar) · endereço/status da loja (contexto de retirada/horário).

## Prioridades

- **P0:** busca por intenção fundida ao Assist (B03+B17) · equivalência/combo no modal (B07) · ofertas por pessoa (B02) · hero contextual sem card ocioso (B01).
- **P1:** exclusões estruturadas (B08) · resgate em vistos (B09) · complete por lacuna (B10) · fidelidade no gasto (B14) · verdade única de pedidos (B13) · checkout assistido a validar (B12) · recompra a validar (B16) · cards comparativos (B05).
- **P2:** bebida por litro (B06) · sacola vazia propositiva (B11) · conta-memória (B15) · filtros explicados (B04).
- **P3:** timing PWA/ponte de canais (B18).

## Limitações explícitas

Sacola vazia por proibição de confirmar adição: checkout, cupom, entrega/retirada, agendamento, Pix, acompanhamento real, pós-compra e recompra com histórico não observados (B12/B16 são hipóteses ancoradas em textos exibidos). Conta fictícia sem pedidos/preferências. Assist com erro de atualização nesta sessão. Loja aberta (11h, terça): comportamento fechado não observado. Mobile apenas. Versão publicada pode estar defasada. Favoritar, compartilhar, instalar PWA e qualquer escrita deliberadamente não acionados.

ZERO DUPLICATE AUDIT. ZERO FALSE INTELLIGENCE. ZERO SUPERFICIAL DISCOVERY.
