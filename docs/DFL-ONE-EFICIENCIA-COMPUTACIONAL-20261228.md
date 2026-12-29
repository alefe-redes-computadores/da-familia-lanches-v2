# Eficiência computacional — causa do consumo e correções (28/12/2026)

## O que aconteceu
Em 28/12 a Vercel pausou os projetos (plano gratuito, processamento ativo acima da franquia). O dono confirmou que o movimento de clientes não aumentou. Voltou após a contratação do plano Pro.

## Fonte dos números
Métricas da própria Vercel, janela de 29/11 a 28/12 (processamento ativo das funções e do filtro de entrada).

| Projeto | Processamento | Observação |
|---|---|---|
| Site oficial (funções) | 4.610 s | 44,6 mil execuções |
| Site oficial (filtro de entrada) | 536 s | 26,8 mil execuções |
| Entregas oficial | 2.774 s | 4,98 mil execuções |
| Homologações | ~610 s | testes |
| Total | ~8.500 s (≈ 2 h 22) | |

**Limitação:** a soma fica abaixo da franquia gratuita que conhecemos (4 h). A diferença não é explicada por estas métricas; a tela de uso da Vercel é a autoridade. O serviço de cobranças não devolveu registros e o painel da Cloudflare não é acessível por aqui.

## Site oficial por rota (30 dias)
Página de produto 1.624 s · worker de mensageria 591 s · cardápio 546 s · filtro de entrada 536 s · acompanhamento 439 s · worker de integração 333 s · campanhas 315 s · prova de saúde 263 s · aceite de pedido 107 s · demais 394 s.

## Causas comprovadas (quase tudo é automático, não é cliente)
1. **Servidor próprio (VPS)** chama o Site e o Entregas em horários fixos, loja aberta ou fechada: mensageria a cada 5 min, prova de saúde a cada 5 min, workers de integração a cada 15 min.
2. **Entregas:** o worker periódico quase sempre encontra a função fria (~0,7 s por chamada). Em 22–28/12 foram 487 s, a grande maioria do Entregas.
3. **Sondagem do acompanhamento:** o worker do Site conferia `/acompanhar` antes de saber se havia mensagem na fila (~100 vezes por dia, função fria e filtro de entrada).
4. **Robôs e rastreadores** nas páginas de produto (coletor de imagens ExaUser, Bing, Facebook, navegadores automatizados). Clientes reais são a menor parte.
5. **Rajada de publicações** de 17 a 20/12 (cerca de 70 no Site oficial): dias de 230 a 510 s, contra 90 a 180 s normais.
6. **Monitor da Cloudflare:** 288 consultas de cardápio por dia, exatas. Custo real, mas pequeno (poucos por cento do total).

## Linha do tempo (Site oficial)
03/12: começa a sondagem do acompanhamento · 07/12: páginas de produto saltam de poucos segundos para 35–90 s por dia (coincidência de data; causa do salto não confirmada no código) · 09–10/12: começa a prova de saúde · 17–20/12: rajada de publicações · a partir de 21/12 o código publicado não mudou.

## Hipóteses descartadas
Aumento de clientes; ciclo de repetição no Worker da Cloudflare (uma consulta por ciclo); invalidação excessiva de cache (a versão oficial não usa cache de borda).

## Correções nesta candidata (não estão no site oficial)
- Cardápio, campanhas, início, produto e sitemap saem da borda, com apagamento na mudança do Gestor. O checkout segue relendo preço e disponibilidade do cadastro.
- Filtro de entrada só em acompanhamento, painel e endereço administrativo.
- Acompanhamento só é sondado com envio pendente.
- Monitor consulta o cardápio em endereço único. **O Worker publicado na Cloudflare precisa ser atualizado** para isso valer; até lá a detecção de queda pode atrasar até 5 minutos.

## Medido em laboratório (mesma carga, 1 hora simulada; borda simulada)
| Movimento | Site oficial hoje | Candidata sem correção | Candidata corrigida |
|---|---|---|---|
| 30 visitas/h | 0,70 s | 1,91 s | 0,95 s |
| 360 visitas/h | 4,74 s | 14,40 s | 0,97 s |

Em movimento fraco a candidata ainda gasta mais que o site oficial atual, porque a página inicial passou a ser montada no servidor.

## Estimativa de economia no Site oficial, após publicação autorizada
Boa parte de filtro de entrada (536 s), sondagem do acompanhamento (parte de 439 s) e campanhas/cardápio (parte de 860 s): na ordem de 1.000 s por mês, menos o custo novo da página inicial. É estimativa; só a medição depois de publicado confirma.

## Fora desta candidata (dependem de decisão ou de outro executor)
- Entregas: baratear o worker periódico (maior ganho isolado; executor do Entregas avisado).
- VPS: reduzir a frequência fora do horário de funcionamento.
- Rastreadores: bloquear coletores que não trazem cliente (firewall da Vercel ou Cloudflare), preservando Google, Bing e Facebook.
- Reduzir dependência da Vercel: monitor e prova de saúde já vivem fora; estudo de hospedagem fica para depois, sem migração agora.

## Correção separada para o site oficial (29/12/2026, preparada e testada, não publicada)

Parte do `main` (9bea23c) e reaproveita a candidata: cache público na borda com purga, filtro de entrada restrito, leitura do cardápio direto da materialização oficial, sem sondar o acompanhamento com a fila vazia.

Dois achados desta rodada:
- No site oficial, salvar um preço ainda servia uma vez o cardápio anterior (invalidação "max" do Next); com o cache na borda essa cópia ficaria 5 min. Corrigido (expira na hora e lê a materialização).
- Telas que gravam direto no banco (ordem das categorias no site oficial; funcionamento da loja na candidata) não avisavam o cache. Agora chamam `/api/admin/publicar-cardapio`.

Laboratório (emuladores, pedidos fictícios; mesma carga de 1 h, mediana de 3): 30 visitas/h 850 → 400 ms de CPU; 360 visitas/h 5.540 → 400 ms. É medida de laboratório, não de produção.

Certificado nas duas versões: preço novo na hora; checkout recusa preço antigo; pausa e reativação de produto; preço e pausa de adicional; campanha salva; gravação direta com aviso ao servidor; falha da purga limitada a 5 min com checkout já recusando; loja fechada recusa na hora. O site não tem controle de quantidade em estoque: "estoque" aqui é disponível/pausado.

Não alterados: VPS (frequência) e Cloudflare. Impacto avaliado: pedidos, pagamentos e retentativas não passam pelo cache (POST e rotas autenticadas). Enquanto o Worker da Cloudflare não for atualizado, a sondagem do cardápio pode receber cópia guardada e perceber uma queda até 5 min mais tarde. Atualizado, ela volta a consultar a origem (288 execuções/dia).

Auditoria ONE informada pelo dono: chamadas ao cardápio 321 → 3.021/semana, com o monitor em cerca de 288/dia desde 10/12 (cerca de 2.016/semana). Portanto o crescimento de chamadas é em boa parte automático; o que foi descartado antes é crescimento de visitantes.

## Chamadas periódicas da VPS (29/12/2026, diagnóstico; nada alterado)

Fonte: saída de leitura da VPS colada pelo dono (timers, scripts e 24 h de log) e o código. Estimativa de CPU pelos números de 30 dias já registrados acima.

| Timer | Por dia | Destino no Site | Precisa com a loja fechada | Possível ajuste |
|---|---|---|---|---|
| dfl-messaging-bridge (5 min) | ~280 | `POST /api/integration/messaging/worker` (claim) | Sim | 15 min fechada. Não foi encontrado no código outro envio imediato das mensagens automáticas: o atraso máximo é o intervalo |
| dfl-live-health (5 min) | 288 | `/api/internal/live-health/receipt` | Sim | Nenhum: a prova de servidor e WhatsApp vale no máximo 10 min |
| dfl-integration-workers (15 min) | ~95 | `POST /api/integration/worker` | Sim (recuperação, e-mails, avisos, aceite automático) | 30 min fechada; o envio do pedido ao Entregas já é imediato na criação |
| dfl-messaging-worker (15 min) | ~95 | pelo script, vai para `DFL_MESSAGING_WORKER_URL` (não conferido; o código não indica rota do Site) | Sim | sem efeito direto no consumo do Site |

Redundante de fato: a sondagem de `/acompanhar` com fila vazia (já corrigida). Estimativa dos dois ajustes, supondo 8 h de loja aberta por dia (suposição): ponte 288 → 160 e workers 96 → 64 chamadas por dia, cerca de 370 s de CPU por mês, perto de 7% do Site. Impacto: mensagens e recuperações esperam até o novo intervalo com a loja fechada; monitoramento sem mudança.

## Publicação na homologação (29/12/2026)
Decisão expressa do dono no chat do Site: "Autorizo publicar a cc202a5 só na homologação e renovar o link". Mesmo aplicativo da cc202a5 (este commit só acrescenta este registro). Sem merge, produção, trava do banco ou mensagens reais.
