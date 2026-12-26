# Gate visual anti-regressão (R11, 24/12/2026)

Antes de dar uma superfície por concluída: capturar no celular (360 px), comparar com a referência aprovada e conferir as regras abaixo. Teste verde sozinho não certifica beleza.

| Superfície | Referência | Regra | Proteção automática |
|---|---|---|---|
| Ofertas da Família | CX03 e o desenho "Carrossel, melhor direção" | um cartão por vez, foto protagonista, preço e Escolher na mesma faixa, economia em verde, pontos dentro da seção | `test-customer-experience-browser.cjs` (largura do cartão) |
| Topo | padrão claro aprovado | ícones sem moldura; Bão no topo, nunca flutuando sobre produtos | mesmo teste |
| Cardápio | Design DNA | selo em texto, contagem sem pílula, "+" em tom suave | captura |
| Sacola | princípio "sem caixas" | lista por linhas; confirmação só quando algo material muda, dizendo o quê | `one-commercial-context-help.test.mjs` |
| Checkout | Design DNA | escolha selecionada em contorno amarelo, um botão amarelo | captura |
| Bão | BG01–BG03, B04 | aviso de segurança em texto discreto, sem quadro | `test-site-r290-premium.cjs` (conteúdo) |
| Geral | mínimo de leitura | nenhum texto abaixo de 12 px | teste de navegador |

Biblioteca de componentes só dá comportamento e acessibilidade; a identidade vem dos tokens e componentes do projeto.
