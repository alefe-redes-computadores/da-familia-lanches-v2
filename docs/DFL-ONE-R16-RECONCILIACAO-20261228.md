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
