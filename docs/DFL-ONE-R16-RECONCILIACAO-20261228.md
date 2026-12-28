# Parecer R16 (HML 2f0f275, HOLD) — estado por item

Nada disto está publicado na homologação. Os itens seguem a numeração do mandato Guardian R16.
"Laboratório" = aplicação real com dados fictícios e emuladores locais; não é homologação.

| Item | Estado | O que mudou / causa | Evidência | O que falta |
| --- | --- | --- | --- | --- |
| S01 autoridade operacional | implementado, aguardando certificação | a conferência só valia no aceite; agora todas as etapas passam pelo servidor (`/api/admin/orders/stage`) | `test-site-autoridade-etapas.cjs`; laboratório: pedido em preparo sem composição não oferece "pronto" | publicar o app e só depois as regras do Firestore (ordem obrigatória; regras exigem autorização) |
| S02 composição | implementado, aguardando certificação | a conferência automática do cardápio refazia o item e apagava a escolha por lanche; sacola e checkout só mostravam "extras por porção" | `test-site-r16-composicao-sacola.cjs`; laboratório 320/390 | lanche avulso continua registrando retirada no recado (só há um lanche) |
| S03 Bão | implementado | correção de pessoas não era lida; vários pedidos na mesma frase viravam um | `test-site-bao-correcao-e-multipedido.cjs`; laboratório: 4 para 2 pessoas, cupom e entrega respondidos | homologação com perguntas inéditas |
| S04 valores | **não reproduzido** | 65,97 x base 66,97 não apareceu: sacola, Bão e checkout deram a mesma base. O Bão agora mostra a base usada | laboratório: base 65,97 e desconto 6,60 | passos exatos do Muse (itens e adicionais da sacola) |
| S05 endereço | implementado | endereço digitado aparecia no checkout como se fosse salvo | laboratório: "Usado só neste pedido" | — |
| S06 campanhas | parcial | link sem produto ou com produto pausado aparecia "No ar"; campanha sem banner não avisava | `test-site-dc02-links-curtos.cjs` | o "denominador 46" não foi localizado: falta a tela exata |
| S07 Admin | implementado, parcial | "Equipe e acesso" (só leitura) encontrável pela busca; relatórios não mostram zero antes de o histórico chegar e avisam total incompleto | laboratório: histórico lista os 2 finalizados | "finalizados 0" do Muse não reproduzido |
| S08 visual | parcial | endereço cortado em 320 px no checkout | laboratório 320/390, entrega e retirada até a confirmação | o parecer não diz quais telas tinham os outros cortes |
| S09 D01–D05 bilateral | **não certificado** | exige publicação consolidada do Site e toques do dono nas duas homologações | — | publicar, ligar o ensaio e executar o roteiro conjunto |

## Por que as certificações anteriores passaram
- A conferência do pedido era testada só no aceite; ninguém testou "marcar pronto" e "despachar".
- A composição era testada no pedido gravado e na tela de produto, nunca depois de a sacola ser conferida contra o cardápio.
- O Bão era testado com poucas formas de correção e uma pergunta por vez.
- Laboratórios usavam cadastros completos; a homologação usa registros antigos e incompletos.

Os testes novos acima rodam no CI e cobrem esses quatro caminhos.

## Publicação na homologação do Site (28/12/2026)
- Decisão expressa do dono: "Autorizado publicar a candidata 0d7b9a1 exclusivamente na homologação do Site."
- O projeto de homologação só monta commits com `[hml]` na mensagem. Este commit acrescenta apenas este registro: o aplicativo publicado é o mesmo da 0d7b9a1.
- Não encerrados: R16-S04, S06, S07, S08 e S09. Regras novas do banco não publicadas (autorização separada).

Publicado e conferido (28/12/2026, ~11:15 UTC): commit `1500aded6564`, deploy `dpl_6p5nb7N8dag9gvziJGQqTVZuHk1X`, `dfl-site-tracking-hml.vercel.app`. `/api/health` ok (integração: envio e repasse configurados); faixa "HML 1500ade" na página; sem erro nos registros (só o aviso `localStorage` do Node). Isolamento: projeto protegido por login Vercel; nenhum arquivo de isolamento mudou desde a 2f0f275; gates de isolamento passam. O identificador do Firebase no ar não foi lido (exige login de administrador em `/hml`).

## Pedido de autorização das regras do banco (NÃO publicadas)
- **Ambiente:** somente o Firestore de homologação (projeto Firebase `dfl-finance`), arquivo `firestore.hml.rules`. Produção (`firestore.rules`) fica para outra autorização, depois de o aplicativo novo estar em produção.
- **O que muda:** o navegador do administrador deixa de poder levar um pedido a Em Produção, Pronto, Saiu para Entrega ou Finalizado, e de gravar o aceite; só o servidor faz isso, depois de conferir o registro.
- **O que continua:** cancelar, voltar para Pendente ou Agendado, editar outros campos, excluir; tudo o que o cliente fazia.
- **Compatibilidade:** o aplicativo publicado (1500ade) já avança pelo servidor. Uma versão anterior aberta em cache receberia recusa ao avançar até recarregar.
- **Verificação no emulador:** `firestore.rules` 41 + 8 casos; `firestore.hml.rules` 60 + 8 casos.
- **Publicação:** pelo dono, no console do Firebase (este executor não tem acesso).
- **Reversão:** colar de volta o texto que está publicado hoje (guardar antes) ou o de `firestore.hml.rules` da 2f0f275, e publicar.

### Complemento da proposta (28/12, tarde)
- **Regras afetadas:** só o bloco `match /Pedidos` (linha `allow update`/`delete`). Fila de integração, horários, fidelidade, catálogo e usuários não mudam.
- **Isolamento:** o texto vai só para o Firestore do projeto `dfl-finance`; o arquivo de produção é outro e não é publicado. O servidor (Admin SDK), o Entregas e o robô não passam por essas regras.
- **Gravações do navegador conferidas:** o Admin grava direto apenas Pendente, Agendado e Cancelado (com fila, horário e fidelidade, que seguem liberados); aceite e avanço vão pelas rotas do servidor. O cancelar e reagendar do cliente passaram para o servidor: a regra atual já os recusava (conferido no emulador, também com o texto do ramo principal).
- **Riscos:** tela antiga do Admin em cache recebe recusa ao avançar até recarregar; se a rota do servidor estiver fora do ar, não há caminho direto para avançar (voltar o texto anterior resolve). Não lemos o texto publicado hoje no console: comparar antes de colar.

## S07 — histórico sem finalizados (depois da publicação; não publicado)
Causa provável: a primeira carga fictícia (21–22/12) gravava "Entregue"; o app lia como "Pendente" e as consultas de histórico não procuravam esse nome, então o pedido não aparecia em andamento nem no histórico (a conta do Muse mostrou 12 de 14). "Entregue" passa a valer como Finalizado (cliente, Admin, projeções). Não conferido nos dados reais da HML (exige login): confirmar após a próxima publicação. Teste: `test-site-historico-grafia-antiga.cjs`.

## Rodada de 28/12/2026 sobre a 594fd4e (não publicada)
Estados abaixo substituem a tabela inicial. "Laboratório" continua não sendo homologação.

| Item | Estado | Achado e mudança | Falta |
| --- | --- | --- | --- |
| S04 valores | **não reproduzido**; proteção ampliada | sacola e checkout usam o mesmo total. O checkout aberto não reconferia o cardápio: agora avisa nas duas etapas e leva à sacola (ensaio com preço mudado em R$ 1,00). Cupom que não vale para tudo diz a base usada. Removida regra fixa do BEMVINDO10. Cupom HML10 em 320/390: 41,99 − 4,20 = 37,79 | itens exatos da sacola do Muse |
| S06 "46" | conferido: fecha | grupos 16+4+7+3+6+10 = 46; 33 à venda. Todos os grupos passam a dizer "N de M à venda" | a mensagem do Bão com "8 pausados" não foi localizada na tela |
| S06 campanhas | implementado | link sem produto/pausado e campanha sem banner avisam (já na 594fd4e) | — |
| S07 finalizados | implementado | relatórios, fidelidade e resumo da conta ainda ignoravam "Entregue"; o resumo nunca reduz contagem | conferir nos dados reais da HML |
| S07 Equipe | conferido em laboratório | o atalho rola até "Equipe e acesso" (só leitura) | — |
| S08 visual | implementado, parcial | selo HML saía por cima da borda dos campos; agora fica na folga do alto. Revisão em 320/390 sem cortes medidos | telas dos cortes do Muse sem identificação |
| Acessibilidade | conferido em 320 | corrigidos: busca, contrastes, resumo de fidelidade e gráfico de origem. Resta o contraste da marca iFood (4,45; cor oficial) | `/acompanhar` não foi auditada |
| Desempenho | conferido local | página inicial: script 374→375 KB, estilo 70 KB, maior elemento 288→312 ms (5 amostras, CPU 4x, emulador) | medição em aparelho real |
| S09 D01–D05 | **não certificado** | roteiro em `DFL-HML-MUSE-RETENTATIVAS-20261225.md`, com as versões atualizadas | Muse ter acesso à HML do Site e toques nas duas homologações |

## Publicação da e48aa3d na homologação do Site (28/12/2026)
- Decisão expressa do dono: "Autorizo publicar a e48aa3d só na homologação do Site".
- Este commit acrescenta apenas este registro (o projeto de homologação só monta mensagens com `[hml]`): o aplicativo é o da e48aa3d.
- Sem merge, sem produção. A trava do banco continua não publicada (autorização separada). S04 não reproduzido; D01–D05 não certificado.

## S04 — investigação complementar (28/12, tarde)
O servidor recusa o pedido quando subtotal ou total do aparelho diferem do cálculo dele em 1 centavo (`PRICE_CHANGED`), e arredondamento não acumula R$ 1,00. Sacola e checkout somam os mesmos itens guardados. Restam só mudança do conteúdo ou do preço da sacola entre as duas telas (por exemplo, "Atualizar pedido" depois de o cardápio mudar), sem prova de que foi o que o Muse viu. Segue **não reproduzido**.

## Defeito encontrado fora do parecer: agendamento do cliente
Cancelar e reagendar falhavam para qualquer cliente (regra do banco recusa). Agora passam por `/api/customer/orders/schedule`. Teste `test-site-agendado-cliente-servidor.cjs` e ensaio no emulador com conta fictícia. Não está na c5681f0.
