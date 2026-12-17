# DFL Site — reconciliação CX, compatibilidade intersistêmica e roteiro de homologação

Base: branch `claude/tender-bohr-fofexf`. Código certificado `99b789f5` (CI remoto verde por dispatch: Sales 50113461119, R85 50113466456; CX17 incluído). Correção de contraste AA do modal CX17 feita depois, com CI redisparado no commit seguinte (ver `docs/DFL-CX01-CX17-POST-PR35-20261217.md`). Nada mergeado.

## 1. Reconciliação do CX17 (documental)
Fontes confrontadas: matriz CX01–CX17 (autoridade GOLD), caderno visual (7 páginas, md5 `c8943b99…`, idêntico nos dois envios) e a matriz anterior. O caderno traz páginas 01–06 (CX01–CX06) e a tabela 07–16; **nenhuma página, linha ou texto define um CX17**. A matriz GOLD declara o CX17 como "referência original ainda não identificada".
Conclusão: todo conceito efetivamente documentado está mapeado em CX01–CX16 (tabela abaixo). Nenhum requisito foi inventado e nenhum item aprovado foi excluído. A ausência do identificador CX17 não bloqueia, **mas isto não declara o CX17 aprovado**: se o proprietário localizar a fonte, ela entra como delta.

## 2. Estado por contrato (honesto)
| ID | Estado | Pendência material |
|---|---|---|
| CX01 | implementado; conferido contra caderno p.01 | foto em faixa larga e marcador sobre a foto não reproduzidos; homologação visual |
| CX02 | contrato v1 implementado com **flags OFF** | quantidade individual **não ativa**: ativar exige autorização específica (flags produtivas) após homologação cruzada. Não declarar concluído |
| CX03 | presente (+delta) | homologação visual |
| CX04 | presente; repetição usa catálogo atual (`planOrderRepeat`: preço/disponibilidade atuais, itens omitidos/alterados sinalizados) | fidelidade visual não homologada |
| CX05 | presente | homologação com canais reais (WhatsApp/e-mail/push) |
| CX06 | presente; remover em ícone | homologação |
| CX07 | implementado (safe-area **simulada** 47px) | aparelho real com notch |
| CX08, CX09, CX10, CX11, CX12, CX13, CX14, CX16 | implementados, com screenshots 320–1024px | CX10/CX14 parciais (ver `DFL-CX01-CX17-POST-PR35-20261217.md`); homologação visual |
| CX15 | implementado | estado autenticado **sem captura visual** |
| CX17 | **implementado** (modal "Personalize seu {produto}": ingredientes sob demanda, adicionais, observação, quantidade) + reconciliação documental (§1) | homologação do proprietário; fonte original do identificador ainda não localizada; quantidade por adicional só com flag (OFF) |

## 3. Compatibilidade intersistêmica (item 8)
Repositórios lidos diretamente do GitHub nesta sessão (somente leitura): `dfl-entregas` (HEAD `f6e139e`) e `dfl-finance` (HEAD `8cd8ead`).
- **DFL Entregas** — receptor `lib/integration/site-order.ts#siteOrderItemsFromPayload` percorre `selectedAddons` com `flatMap` sem deduplicar e ignora campos desconhecidos. Executei a função real (bundle esbuild) com um item v1: entrada `[ovo, ovo, bacon]` + `addonSelections` + `addonContractVersion:1` → saída `selected_addons=[ovo, ovo, bacon]`, `selectedAddons=[ovo, ovo, bacon]`, `line_total=39.94`, `quantity=2`. Exibição (`components/home/SiteOrderSnapshot.tsx`) usa chave por índice: cada unidade aparece. `scripts/test-r242-site-combo-receiver.cjs`: 110 verificações aprovadas. **Compatível.**
- **DFL Finance** — busca por consumo de itens/adicionais de pedidos do Site (`selectedAddons`, `site_order`, `order.created`) não encontrou leitura de adicionais; só aparecem scripts de identidade de venda/ledger. Não encontrei consumidor de adicionais. Limite: não executei o Finance; a ausência é de código, não de teste de integração.
- **Gestor / impressão / e-mail (neste repositório)** — leem a lista expandida; e-mail agora agrupa por `id` ("2× Ovo"); impressão/Gestor cobertos por testes do próprio repo.
- **Workers**: não identifiquei repositório separado; **não verificado**.
Esta verificação é estática + execução do receptor; **não substitui homologação ponta a ponta** com pedido real, e não autoriza ligar as flags.

## 4. Roteiro objetivo de homologação (proprietário)
Pré-requisito: abrir o preview da branch/commit. Evidências de referência em `docs/evidence-cx/`.
1. **Produto** (`/ofertas-da-familia/familia-uai`, celular): cabeçalho "← Cardápio", coração e compartilhar; menu com WhatsApp/Copiar link; CTA amarelo; chips do combo. Comparar com caderno p.01.
2. **Carrinho**: ícone de remover (lixeira) com toque confortável; "Esvaziar" protegido; sem card de histórico (convidado).
3. **Carrinho logado com pedido em andamento**: deve aparecer "Pedido em andamento" e abrir Meus pedidos; logado sem pedido em andamento: não aparece. (CX15 — sem captura nossa.)
4. **Meus pedidos → Pedir novamente**: preço e disponibilidade atuais, itens omitidos/alterados avisados.
5. **Checkout**: WhatsApp marcado, e-mail desmarcado, botão único (caderno p.05).
6. **Home**: ordem dos avisos (loja primeiro); "N favorito(s)" + "Limpar"; barra inferior recolhe ao rolar e volta ao subir.
7. **Aparelho com notch** (iPhone): cabeçalho abaixo da barra de status, sem sobreposição (CX07).
8. **Modais**: X de fechar discreto, toque fácil.
9. **Desktop ≥768px**: ajuda flutuante some sobre os favoritos.
10. **Modal CX17** (`/lanches/uai` e `/ofertas-da-familia/familia-uai`, toque em Adicionar/Personalizar, 320–768px): título "Personalize seu …"; "Ver ingredientes" abre/fecha; "Adicionais opcionais", observação (contador 0/180) e o preço no botão amarelo **legíveis** (o preço do botão ficava amarelo sobre amarelo, corrigido); "−" só fica apagado quando a quantidade é 1. Com notch: cabeçalho amarelo do modal abaixo da barra de status.
Critério: qualquer divergência registrada vira ajuste; sem aprovação não há merge.

## 5. Bloqueios / decisões que dependem do proprietário
- Autorização para ligar `DFL_ADDON_QUANTITY_V1` / `NEXT_PUBLIC_DFL_ADDON_QUANTITY_V1` (fora da autorização de merge/publicação). **Em 2026-12-17 o proprietário confirmou que as variáveis não existem na Vercel** (recurso desligado por padrão; ver `docs/DFL-FLAGS-ADICIONAIS-CONFIRMACAO-20261217.md`). Segue sem autorização para ativar.
- Base da #37 (`main` atual vs. empilhar sobre #36).
- Parecer independente e homologações físicas/visuais: **ainda não obtidos** — condição do merge não cumprida.
