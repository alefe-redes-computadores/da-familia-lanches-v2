# Caderno "Bão — Absolute Commercial Intelligence GOLD" (volume 02) — absorção e confronto

Recebido do proprietário em 23/12/2026, com o adendo de absorção integral e cumulativa. 79 páginas: especificação (p. 1–31) e o atlas
original de 48 páginas em anexo. SHA-256 não gravado aqui; o PDF **não** entra no repositório (público e grande), como o volume 01
(`docs/one/originais/caderno-dfl-site-bao-indice.md`). O atlas é o mesmo patrimônio visual já indexado ali.

Lido: texto integral; desenhos do atlas vistos em tamanho legível. Os pareceres do Muse complementam este caderno, não o substituem.
Decisões mais recentes do proprietário prevalecem (ex.: retentativas deixaram de ser "reservadas": D01–D05).

Estados: **E** existe · **F** feito nesta etapa · **P** parcial · **A** ausente · **C** existe/feito, falta certificar na tela.
"Existe" foi conferido por código, não por homologação.

## Contratos do volume 02

| Contrato | Estado | O que há / o que falta |
|---|---|---|
| Autoridade única por fato | P | Catálogo, cupom, canais e agenda têm autoridade. Falta alinhar cabeçalho × rodapé × Bão no horário (achado Muse P1). |
| Memória e continuidade | F/C | Conversa sobrevive a recarregar na mesma aba, expira em 2 h, some ao sair ou trocar de conta; preços relidos. |
| Compreensão composta | P | Duas perguntas de cartão/vale respondidas; restrição mantida na comparação. Outras combinações de intenções seguem com uma resposta. |
| Ingredientes e personalização | P | Retirada de item com quantidade já tratada; faltam retiradas de pão/hambúrguer/ovo (dependem do cadastro) e edição na sacola. |
| Pagamento e reconciliação | P | "Pedido recebido" ≠ "pago" preservado. Bandeiras e vale não têm cadastro: o Bão diz que não sabe e leva à equipe. |
| Frete, campanha e operação | E/P | Regras do checkout; cotação depende do bairro. |
| Pós-venda e comunicação | F/P | Cancelar, mudar pedido, entrega, cobrança, mensagem não recebida, reclamação e recado respondidos. Link expirado: depende do D05. |
| Bão Gestor e Ligeiro | A | Não há coleta de demanda não atendida nem voz do cliente. Exige desenho de dados mínimos antes. |
| Experiência e linguagem | F/C | Sem frases de motor de busca; falta laboratório visual desta rodada. |
| Reuso de patrimônio | E | Sem motor novo: `baoService` é só o reconhecimento de atendimento antes da busca. |

## Jornadas compostas (laboratório A–E)

A descoberta → carrinho → retorno: P. B financeiro com link expirado: A (D05). C mudança no meio da conversa: P (cardápio e agenda
relidos; campanha e frete sem cenário). D gestor: A. E resiliência (sem rede, troca de conta): P (troca de conta coberta por teste).

## Conceitos visuais (BA-D) relevantes ao cliente

| Conceito | Estado | Observação |
|---|---|---|
| D01 convite e menu | E | |
| D03 bebida complementar, sem repetir a do combo | E | `smartCart`, `catalogDrinkPresence` |
| D05 favoritos | E/P | Salvos no aparelho; o Bão pouco os usa. |
| D06 busca que entende pedido | E/P | `searchByIntent`; faltam sinônimos (refrigerante, "x salda"). |
| D10 recuperação de falha de envio | E | `orderOutcomeRecovery` |
| D11 acompanhamento com personalidade | E/P | |
| D13 "Uai, cadê esse trem?" com alternativas | P | Texto honesto feito; alternativas visuais na busca da vitrine faltam. |
| D14 404 | E | |
| D16 meus pedidos | E | |
| D17 Pix | E | |
| D21 similares sem afirmar equivalência | P | |
| D23–D25 aprende com recusa, preferências, desligar sugestões | P/A | |
| D28 composição (bebida já dentro do combo) | E | |
| D31/D36/D37 memória útil, personalização anterior, controle do cliente | P/A | "Pedir novamente" existe; controle de memória não. |
| D38 retorno ao site | E/P | |
| D39–D42 voz e intensidade | P | `baoVoice`; sem controle no Admin. |
| D47 fim do cardápio · D48 sair da conta · D49 janelas | A/P/E | |
| D50–D60, D62, D69–D70 gestor | P | Ver `DFL-ONE-BAO-ADMIN-BA01-BA28-20261222.md`. |
| D63 quantidade no cartão do cardápio | P | |
| D76–D84 família de inteligências, biblioteca, relançamento | A | Visão futura; sem promessa nesta candidata. |
| ONE-013…061 (nova tentativa, endereço, duplicados, taxa) | P/A | Entra na engenharia de retentativas (D01–D05). Endereços duplicados: ausente. |

## HS01–HS98

Os enunciados do volume 02 são títulos com o mesmo critério de aceite (cenário positivo, negativo e de recuperação, com evidência
independente) e o próprio caderno os marca "a verificar". Entram na certificação da candidata por área, não um a um nesta tabela.
