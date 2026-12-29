# Convergência direcionada — parecer Muse no par Site 4db01e4 × Entregas 722a457 (29/12/2026)

Mandato do dono "Targeted Final Convergence" (PR #188). Sem merge, produção ou mensagens reais; nenhuma regra de negócio alterada.
O texto integral do parecer não foi recebido pelo executor: os diagnósticos abaixo partem do resumo colado pelo dono.

| Item | Diagnóstico | Correção | Evidência | Situação |
|---|---|---|---|---|
| 1. Linha do tempo do cliente | Quem compra sem conta só tinha o andamento consultado com "Meus pedidos" aberto; o aviso da página inicial ficava parado. Cliente logado usa escuta ao vivo do mesmo pedido. | `lib/guestOrderRefresh.ts` (uma leitura), usada pela página inicial (abrir, voltar, 90 s) e pela janela | jornada "convidado…", defeito plantado | Laboratório. Causa no cenário exato do Muse não confirmada (não se sabe se era convidado) |
| 2. Agendado 1006 atrasado / horário vencido no checkout | Cliente via "Pedido agendado" para sempre; rascunho trazia horário passado | "Agendamento atrasado" (janela, banner, início, convidado, link público); rascunho descarta horário passado | teste, jornada, defeito plantado | Laboratório |
| 3. Troco calculado | Só a confirmação calculava | `changeLine` no checkout, confirmação, "Meus pedidos" e cartão do Admin | teste | Laboratório |
| 4. Bão / "teto removível" | Interpretado como: limite e "só combos" precisam poder ser tirados na barra "Sua compra" | "Tirar o limite" e "Ver lanches também" | teste | Interpretação do executor: confirmar com o parecer |
| 5. Versão | Selo com 7 caracteres, `/api/health` com 12; commit de publicação vazio dava SHA diferente do aplicativo | 12 caracteres em tudo; publicar o próprio commit do aplicativo com `[hml]` | conferir `/api/health` após publicar | Resolvido na publicação |
| 6. Reenvio de aviso com falha | Sem agendador na HML, o pendente só saía por atividade; não havia ação no Admin | Admin > saúde da operação: "Reenviar avisos pendentes ao Entregas" (`/api/admin/orders/relay-pending`), mesmo envio, respeita espera e limite, não reativa falhas definitivas | teste, contrato de rota | Envio real na HML não exercitado. Agendador: só produção (VPS, 15 min) |
| 7. Pix bilateral e D01–D05 hospedados | Ausência de exercício, não falha demonstrada | — | — | Não certificado; pedido ao executor do Entregas |

Próximos passos: publicar a candidata só na HML, pedir ao Entregas a conferência do par e ao Muse o reteste dos itens 1 a 6.
