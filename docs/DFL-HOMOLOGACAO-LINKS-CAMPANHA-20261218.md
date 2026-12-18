# Homologação dos links de campanha (DC15) — 18/12/2026

Método: build de produção local (`next start`) com o cardápio e as campanhas reais de produção (cópia somente leitura),
celular (Pixel 5) e computador (1440 px). **Nenhum pedido foi criado**: o teste abre a janela de compra, não finaliza,
e confere que não houve nenhuma chamada a `/api/orders` nem ao painel. Nenhuma escrita em produção.

| Verificação | /p/5uai | /p/bitela | /p/artesanal |
|---|---|---|---|
| Produto certo (nome do cardápio) | ✅ | ✅ | ✅ |
| Preço igual ao do cardápio | R$ 49,99 ✅ | R$ 72,99 ✅ | R$ 84,99 ✅ |
| Preço antigo / economia | R$ 70,00 · economize R$ 20,01 ✅ | R$ 105,00 ✅ | R$ 114,00 · economize R$ 29,01 ✅ |
| Composição | 5 sanduíches UAI + ingredientes ✅ | Bitela + Kuat 2L ✅ | Peleja + Kuat Guaraná 2L ✅ |
| Faixa da oferta + WhatsApp com `ref:` do link | ✅ | ✅ | ✅ |
| Origem guardada no aparelho (só código) | ✅ | ✅ | ✅ |
| Evento de visita enviado uma única vez | ✅ | ✅ | ✅ |
| Sem rolagem lateral (celular e computador) | ✅ | ✅ | ✅ |
| Fora do índice (noindex) | ✅ | ✅ | ✅ |
| Botão de compra abre a personalização | ✅ | ✅ | ✅ |
| Nenhuma chamada de pedido | ✅ | ✅ | ✅ |

Link inexistente (`/p/inexistente`): aviso "Não encontramos esta oferta", único caminho é o cardápio; nenhum outro link é listado.

## Defeito encontrado e corrigido na homologação
Na Família Artesanal o Kuat aparecia duas vezes ("Kuat Guaraná 2L" no componente e "Kuat 2L" acrescentado pelo DC11),
porque a comparação de nomes era literal. Passou a comparar palavra por palavra; teste novo cobre o caso.
Correção do levantamento anterior: com a comparação correta, os combos que realmente anunciam bebida fora dos
componentes são **Combo Bitela (Kuat 2L)**, **Combo Apruma (Fanta 1L)** e as promoções 1, 2, 5, 6, 7 e 10.

## Só confirmável em produção (depois da publicação)
- Os três links com o cardápio e a configuração reais do banco (aqui o banco não é acessível).
- Estados pausado/vencido/agendado com dados reais (cobertos por teste automático, não por dado de produção).
- Salvar link no painel e ver os resultados por link.
- Pixel: só se um número for cadastrado.
