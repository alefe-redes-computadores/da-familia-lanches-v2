# Revisão dos itens antigos abertos (27/12/2026)

Pedido do dono: revisar os itens antigos e concluir, sem trocar a candidata 29f6ee2 que está na homologação.
Nada daqui está publicado; entra na próxima publicação consolidada. "Certificado" continua dependendo do Muse.

## Concluídos agora (implementados, aguardando certificação)
| Origem | Item | Prova |
|---|---|---|
| BA-16 | relatórios comparam 30 dias (só com histórico que cubra a janela anterior) | `test-admin-relatorio-variacao` |
| BA-24 | busca salva no Admin (telefone e e-mail não são guardados) | `test-admin-buscas-salvas`, laboratório |
| BA-25 | rascunho recuperável em produto, cupom e campanha | `test-admin-rascunhos`, laboratório |
| BA-23 | desfazer a última edição de produto (não oferece quando a foto mudou) | laboratório |
| BA-17 | ficha com histórico completo do cliente, sob pedido | laboratório |
| BA-14 | cancelamento avisa sobre benefício e cupom usados | `test-admin-cancelamento-efeitos` |
| BA-15 | erros do Admin em linguagem humana | `test-admin-erros-humanos` |
| BA-01 | motivo privado para manter ofertas iguais | conferência no editor |
| B06 | Bão retoma o item de antes e lembra as perguntas | `test-site-bao-retomada`, laboratório |
| telas | vazios de Relatórios, contagem de Cancelados, aviso de horários não publicados | auditoria das telas a 360 px |
| desempenho | página inicial mais leve | medição abaixo |

## Já atendido no código (registro estava desatualizado)
- Bão Gestor aponta bem mais contradições que "duas regras": combo com item pausado, item não vinculado, preço anterior
  acima dos avulsos, combos iguais com preços diferentes, link de anúncio quebrado, canal sem link, cartão desligado com bandeira.

## Desempenho (laboratório, 360 px, CPU 4x, rede lenta) — `main` × PR
Maior conteúdo visível 4,7 s → 1,1 s; script parado 980 → 26 ms; salto de tela 0,064 → 0,007.
Ainda pior que a `main`: JavaScript 376 → 418 KB e tempo de bloqueio 334–369 → 455–482 ms (a vitrine agora chega desenhada
do servidor e é hidratada). Sem medição em aparelho real.

## Dependem de fora ou do dono
Homologação do Muse; aparelho físico; Site × Entregas publicados; BOT; risco por tempo de preparo (BA-13); link do iFood
Premium; bandeiras e vales no cadastro; datas do Natal; regras de operador.
