# Matriz única pré-publicação — Candidata cumulativa (24/12/2026)

Mandato "Absolute Cumulative Candidate Gold", seção 13. Estados: **I** = implementado, aguardando certificação independente ·
**P** = parcial · **NV** = não verificado por este executor. Nada aqui está homologado (Muse e dono ainda não reauditaram).
"Commit do teste" é o último commit que alterou o teste citado, não prova sozinho o requisito. Testes listados fora do CI
podem não rodar no GitHub.

## Parecer 2026-12-23 (AUD-01 a AUD-13) e rehomologação 8077f4a
| ID | Requisito | Estado | Teste/cenário | Commit do teste | Referência visual | Pendência |
|---|---|---|---|---|---|---|
| AUD-01 | Catálogo testável na HML | I | `test-hml-seed-gate` | 97048a7 | — | — |
| AUD-02 | Busca por termo, sinônimo e frase | I | `test-site-busca-inteligente` | 2fda8c2 | CX33 | "hamburguer sem cebola" a conferir com o cardápio da HML |
| AUD-03 | Modal, página e personalização | I | `test-site-addon-quantity-browser` | f26010e | CX20/23/24 | — |
| AUD-04 | Identificação HML em todas as superfícies | I | `test-hml-conformidade-p0` | 19cecc6 | — | conferir sobreposição no hospedado |
| AUD-05 | /hml reconhece a conta e lista cenários | I | `test-hml-admin-teste` | 4e7cd5e | — | — |
| AUD-06 | Admin isolado e rotulado | I | `test-hml-rules-certificacao` | 66b5999 | — | regras publicadas dependem do dono |
| AUD-07 | Nenhum contato real na HML | I | `test-site-hml-isolamento-externo` | 4c4c560 | — | criativo só é ajustado quando a HML lê o cardápio |
| AUD-08 | Contagens coerentes e explicadas | P | `test-admin-orders-authority-v1` | 1604405 | — | Promoções reconferidas em laboratório (25/12): vitrine 9 à venda (3 + 6 nas ofertas); Admin mostra "16 produtos · 9 à venda". /hml explica no código que o total de pedidos inclui os que não são da conta de teste (conferido por leitura, sem ensaio hospedado) |
| AUD-09 | Horário e status de uma só fonte | I | `test-admin-dv03-loja-estado-unico` | e5e0585 | — | — |
| AUD-10 | Bão responde intenções sem metadados | I | `test-site-bao-atendimento` | 30adb38 | B04 | — |
| AUD-11 | Sem sobreposição ou truncamento | P | `test-admin-painel-sem-estouro-e-ferramentas` | 657b1c9 | — | aparelho físico não testado |
| AUD-12 | Telefone da conta consistente | I | `test-site-r85-contact-correction` | 9964c54 | CX27 | — |
| AUD-13 | Cupom encontrável e caminho certo | I | `test-site-cupom-autoridade-unica` | 5e0a6e0 | CX45 | regra BEMVINDO10 no Admin depende do dono |
| R8077-P1-preço | Bão a R$ 12 em todas as superfícies | I | `test-hml-seed-gate` | 97048a7 | — | corrigido no cardápio fictício; conferir na HML publicada; produção segue o cadastro do Admin |
| R8077-P3-reload | Conversa do Bão sobrevive ao recarregar | I | `test-site-bao-continuidade` | 2b85d63 | — | — |
| R8077-P3-sacola | Sacola altera a personalização | I | `test-site-sacola-alterar` | e1cf28a | — | — |
| ORD2-D-cor | Uma cor por significado; uma ação amarela por tela | P | `test-site-estrutura-compartilhada` | fbad499 | Folha de DNA | áreas do Admin percorridas em laboratório a 360/412 (25/12); opção escolhida conforme CX37/CX39; aparelho físico não testado |

## HS01–HS98 (enunciados do caderno GOLD)
| ID | Requisito | Estado | Teste/cenário | Commit do teste | Referência visual | Pendência |
|---|---|---|---|---|---|---|
| HS01 | Header proporcional | I | — | — | CX18/CX40 | conferir em aparelho |
| HS02 | Identidade Bão | I | `test-site-bao-identidade` | 1ee7d2b | CX34 | — |
| HS03 | Hierarquia de botões | P | `test-site-estrutura-compartilhada` | fbad499 | CX18–CX56 | pranchas com estado P na matriz visual |
| HS04 | Densidade visual | P | `test-site-estrutura-compartilhada` | fbad499 | CX18–CX56 | pranchas com estado P na matriz visual |
| HS05 | Safe area e sobreposição | P | `test-admin-painel-sem-estouro-e-ferramentas` | 657b1c9 | — | safe-area e teclado reais não medidos |
| HS06 | Proporções transversais | P | `test-site-estrutura-compartilhada` | fbad499 | CX18–CX56 | pranchas com estado P na matriz visual |
| HS07 | Continuidade conversacional | I | `test-site-bao-continuidade` | 2b85d63 | B04 | — |
| HS08 | Resposta fundamentada | I | `test-site-bao-perguntas-basicas` | 87d9c4a | — | — |
| HS09 | Métodos de pagamento | I | `test-site-bao-atendimento` | 30adb38 | CX45 | — |
| HS10 | Atualização administrativa | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS11 | Ingredientes e retiradas | I | `test-site-catalogo-completude` | 9fb4a17 | CX20/23/24 | — |
| HS12 | Contexto do carrinho | I | `test-site-bao-momentos` | 2fda8c2 | BA-P01–P04 | — |
| HS13 | Sugestões contextuais | I | `test-site-bao-momentos` | 2fda8c2 | BA-P01–P04 | — |
| HS14 | Recuperação humana | I | `test-site-bao-atendimento` | 30adb38 | — | — |
| HS15 | Preservar contexto no encaminhamento | I | `test-site-bao-retorno` | bfd8c4c | — | — |
| HS16 | Menu semântico | I | `test-site-r10-assist` | 1ee7d2b | CX19 | — |
| HS17 | Conta pedidos fidelidade | I | `test-site-estrutura-compartilhada` | fbad499 | CX27/CX47 | conferido em laboratório com conta de teste sem pedidos |
| HS18 | Consistência de navegação | I | `test-site-r10-assist` | 1ee7d2b | CX19 | — |
| HS19 | Lacunas de conhecimento Admin | I | `test-site-bao-aprendizado` | ec08085 | BG01–BG03 | — |
| HS20 | Inteligência comportamental | I | `test-site-bao-sinais` | d39ce36 | D50–D70 | uso real ainda não existe para validar |
| HS21 | Recuperar produto ausente | P | `test-site-busca-inteligente` | 2fda8c2 | CX33 | equivalência de produto não é afirmada |
| HS22 | Alternativas equivalentes | P | `test-site-busca-inteligente` | 2fda8c2 | CX33 | equivalência de produto não é afirmada |
| HS23 | Atualização de catálogo | I | `test-site-catalogo-autoridade-carregamento` | 2fda8c2 | — | — |
| HS24 | Investigar persistência | I | `test-site-bao-busca-memoria` | 80e50fc | — | — |
| HS25 | Retomar conversa | I | `test-site-bao-continuidade` | 2b85d63 | B04 | — |
| HS26 | Laboratório independente | NV | — | — | — | homologação independente (Muse) |
| HS27 | Falha de dados versus indisponibilidade | I | `test-site-catalogo-autoridade-carregamento` | 2fda8c2 | CX49 | — |
| HS28 | Privacidade | I | `test-site-config-privada` | 78d36f3 | — | — |
| HS29 | Incorporar conceitos S01–04 | P | — | — | — | processo contínuo, não é item fechável |
| HS30 | Descoberta autônoma | P | — | — | — | processo contínuo, não é item fechável |
| HS31 | Estado operacional | I | `test-site-catalogo-autoridade-carregamento` | 2fda8c2 | — | — |
| HS32 | Canais oficiais | I | `test-site-bao-experiencia` | 879bae0 | CX32 / SITE-CH01–02 | — |
| HS33 | Pré-pagamento | I | `test-gold-pix-confirmation` | 1604405 | CX50 | confirmação de Pix é manual pela equipe |
| HS34 | Links de rastreamento | I | `test-site-r253-tracking` | 1604405 | CX52–CX55 | envio real do link não testado |
| HS35 | Pós-venda | I | `test-site-redelivery` | 062a845 | CX56 | — |
| HS36 | Conversas encadeadas | I | `test-site-bao-continuidade` | 2b85d63 | B04 | — |
| HS37 | Mudança durante conversa | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS38 | Descoberta por capacidades | I | `test-site-bao-conhecimento` | 879bae0 | — | — |
| HS39 | Lacunas administrativas | I | `test-site-bao-aprendizado` | ec08085 | BG01–BG03 | — |
| HS40 | Utilidade segurança recuperação | I | `test-site-bao-contas` | 647d81a | — | — |
| HS41 | Pré-pedido | I | `test-site-bao-momentos` | 2fda8c2 | — | — |
| HS42 | Durante pedido | I | `test-one-tracking-browser` | 775fb61 | CX52 | — |
| HS43 | Pós-pedido | I | `test-site-redelivery` | 062a845 | CX56 | — |
| HS44 | Mudança dinâmica Admin | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS45 | Invalidar conhecimento obsoleto | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS46 | Cotação de frete | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS47 | Campanhas | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS48 | Cancelamento autorizado | I | `test-admin-cancelamento-efeitos` | b5a436a | — | — |
| HS49 | Configurações com impacto comercial | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS50 | Transições consistentes | P | — | — | — | transições só conferidas por captura |
| HS51 | Memória contextual | I | `test-site-bao-continuidade` | 2b85d63 | B04 | — |
| HS52 | Aprendizado controlado | I | `test-site-bao-aprendizado` | ec08085 | — | — |
| HS53 | Variação linguística | I | `test-site-bao-linguagem` | bab5266 | — | — |
| HS54 | Perguntas compostas | I | `test-site-bao-perguntas-basicas` | 87d9c4a | — | — |
| HS55 | Reuso GPT | I | `test-one-bao-commercial-context` | 2fda8c2 | — | convergência seletiva; sem merge integral |
| HS56 | Conhecimento institucional | P | `test-site-bao-dominios` | 5e0fa15 | — | central institucional parcial no Admin |
| HS57 | Contexto autenticado | I | `test-site-bao-contas` | 647d81a | — | — |
| HS58 | Preferências consentidas | I | `test-site-config-privada` | 78d36f3 | — | — |
| HS59 | Evolução sem FAQ | I | `test-site-bao-identidade` | 1ee7d2b | CX34 | — |
| HS60 | Autoridade compartilhada | I | `test-site-bao-catalogo-vivo` | d21330d | — | — |
| HS61 | Bilateral cliente gestor | I | `test-site-bao-sinais` | d39ce36 | D50–D70 | uso real ainda não existe para validar |
| HS62 | Demanda não atendida | I | `test-site-bao-aprendizado` | ec08085 | BG01–BG03 | — |
| HS63 | Oportunidades com evidência | I | `test-site-bao-aprendizado` | ec08085 | BG01–BG03 | — |
| HS64 | Sessão | I | `test-site-bao-contas` | 647d81a | — | — |
| HS65 | Permissões | I | `test-site-bao-contas` | 647d81a | — | — |
| HS66 | Privacidade e revisão | I | `test-site-bao-sinais` | d39ce36 | D50–D70 | uso real ainda não existe para validar |
| HS67 | Recuperação de desconhecimento | I | `test-site-bao-atendimento` | 30adb38 | — | — |
| HS68 | Encaminhamento humano | I | `test-site-bao-atendimento` | 30adb38 | — | — |
| HS69 | Site × Entregas | P | `test-site-redelivery` | 062a845 | — | HS106: ensaio hospedado Site × Entregas bloqueado (segredos) |
| HS70 | Evolução contínua | I | `test-site-bao-sinais` | d39ce36 | D50–D70 | uso real ainda não existe para validar |
| HS71 | Recuperação comercial | P | `test-site-busca-inteligente` | 2fda8c2 | CX33 | equivalência de produto não é afirmada |
| HS72 | Alternativas | P | `test-site-busca-inteligente` | 2fda8c2 | CX33 | equivalência de produto não é afirmada |
| HS73 | Pagamento online antecipado presencial | I | `test-site-bao-atendimento` | 30adb38 | CX45 | — |
| HS74 | Métodos dinâmicos | I | `test-site-bao-atendimento` | 30adb38 | CX45 | — |
| HS75 | Reconciliação financeira | I | `test-gold-pix-confirmation` | 1604405 | CX50 | confirmação de Pix é manual pela equipe |
| HS76 | Prevenir duplicidade | I | `test-gold-pix-confirmation` | 1604405 | CX50 | confirmação de Pix é manual pela equipe |
| HS77 | Diagnóstico de comunicação | I | `test-admin-dv06-mensageria-topo` | ee61ee9 | — | sem disparo real |
| HS78 | Recuperação cadastral | I | `test-site-r32-guest-cart-recovery` | 1ee7d2b | — | — |
| HS79 | Barreiras de conversão | I | `test-site-bao-gestor` | 769ba10 | — | — |
| HS80 | Descoberta autônoma | P | — | — | — | processo contínuo, não é item fechável |
| HS81 | Separar linguagem interna e humana | I | `test-admin-linguagem-sem-jargao` | 0bc6ed9 | — | — |
| HS82 | Omitir informação irrelevante | I | `test-site-bao-linguagem` | bab5266 | — | — |
| HS83 | Não expor critérios internos | I | `test-admin-linguagem-sem-jargao` | 0bc6ed9 | — | — |
| HS84 | Adaptar profundidade | I | `test-site-bao-linguagem` | bab5266 | — | — |
| HS85 | Progressive disclosure Admin | P | `test-admin-ux03c-secoes-e-cupons` | 01d0e70 | CX36 | CX36–CX39 comparadas em laboratório (25/12); demais telas sem prancha própria seguem o padrão; falta homologação independente |
| HS86 | Mensagens geradas | I | `test-bot-mensagens-negrito-pix-antecipado` | 7beeed8 | — | sem envio real |
| HS87 | Não relaxar restrições | I | `test-site-bao-perguntas-basicas` | 87d9c4a | — | — |
| HS88 | Clareza natural | I | `test-site-bao-linguagem` | bab5266 | — | — |
| HS89 | Não expor logs | I | `test-admin-linguagem-sem-jargao` | 0bc6ed9 | — | — |
| HS90 | Propagar ao Ligeiro | NV | — | — | — | Ligeiro é do Entregas (PR #33) |
| HS91 | Responsividade residual | P | `test-admin-painel-sem-estouro-e-ferramentas` | 657b1c9 | — | safe-area e teclado reais não medidos |
| HS92 | Ingredientes com quantidade | I | `test-site-catalogo-completude` | 9fb4a17 | CX20/23/24 | — |
| HS93 | Unificar conhecimento e personalização | I | `test-site-bao-conhecimento` | 879bae0 | — | — |
| HS94 | Divergência no Bão gestor | I | `test-site-bao-aprendizado` | ec08085 | BG01–BG03 | — |
| HS95 | Verificações puladas | P | — | — | — | aparelho físico, leitor de tela e rede real não verificados |
| HS96 | Revalidar 13 achados | I | — | — | — | 13 achados abaixo |
| HS97 | Compatibilidade entre versões | P | `test-site-redelivery` | 062a845 | — | HS106: ensaio hospedado Site × Entregas bloqueado (segredos) |
| HS98 | Preservar performance recuperada | B | — | 3728d26 × a343c4b | — | medido em 25/12 no laboratório (celular simulado, 7 rodadas); ver abaixo; aparelho e rede reais não medidos |

## HS99–HS107, S01–S19 e CX

- HS99–HS107: tabela em `DFL-ONE-ADENDOS-23122026.md` (HS106 continua bloqueado: faltam segredo de assinatura, endereço do Entregas e segredos de automação das HML; criação depende do dono).
| ID | Requisito | Estado | Teste/cenário | Commit do teste | Referência visual | Pendência |
|---|---|---|---|---|---|---|
| S01 | Entrada e navegação | I | `test-site-r10-assist` | 1ee7d2b | CX18/19/40/41 | — |
| S02 | Catálogo coerente em card, página, modal e busca | I | `test-cx-catalog-authority` | f26010e | CX21 | — |
| S03 | Campanhas com condições e vigência | I | `test-admin-dv05-campanhas-etapas` | 1604405 | CX18 | — |
| S04 | Personalização por unidade, exclusões e edição | I | `test-site-catalogo-completude` | 9fb4a17 | CX20/23/24/43 | sem personalização por unidade onde o combo não a tem |
| S05 | Benefícios e diferença exata | I | `test-site-dc07-dc08-cupom-frete` | dd544cb | CX45 | — |
| S06 | Checkout antecipa taxa, mínimo e horários | I | `test-site-checkout-simplificado` | fafca92 | CX44/45 | — |
| S07 | Bão responde orçamento, pessoas, pedido | I | `test-site-bao-perguntas-basicas` | 87d9c4a | B04 | — |
| S08 | Termos de busca do roteiro | I | `test-site-busca-inteligente` | 2fda8c2 | CX33 | reconferir na HML |
| S09 | Visitante e autenticado: conta e pedidos | P | `test-site-estrutura-compartilhada` | fbad499 | CX25–30 | Meus pedidos com histórico real não capturado neste lote |
| S10 | Admin: fila, edição, campanhas, horários | P | `test-admin-orders-operation-v3` | 1604405 | CX36–39 | — |

- S11–S19: enunciados agrupados no caderno (atualização dinâmica, frete, cancelamento, oportunidades do gestor, recuperação contextual,
  alternativas comerciais, estados financeiros, diagnóstico de comunicação, abertura contextual); cobertos pelas linhas HS44–HS49,
  HS63, HS71–HS77 acima, sem certificação própria.
- CX01–CX17 (caderno de 17/12): `DFL-CX01-CX17-POST-PR35-20261217.md`, com os estados daquela data; CX17 segue como lá registrado.
  Onde uma prancha de 24/12 cobre a mesma tela, vale a mais nova.
- CX18–CX56 (pranchas de 24/12): `DFL-ONE-CX18-CX56-MATRIZ-20261224.md`.

## Condições antes de publicar na HML
1. Fechar ou justificar os itens P das pranchas; 2. CI local e do GitHub verdes no SHA final; 3. telas em 320/390/430 e desktop;
4. repetir a medição de desempenho; 5. um único envio `[hml]`.

## Candidata de homologação — 24/12, tarde
- Pranchas e itens G01–G08: estado em `DFL-ONE-CX18-CX56-MATRIZ-20261224.md`.
- Conferência em laboratório (telas de celular simuladas); sem aparelho físico.
- Pendências reais: homologação Muse e do dono; ensaio Site × Entregas nas duas HML (HS106); "taxa paga" e nova tentativa pelo link público dependem de dado/contrato do Entregas; aviso no aparelho desligado por chave e só verificável no domínio oficial; BOT fora deste escopo.

## Laboratório de 25/12/2026 (dados fictícios; não é homologação)

Desempenho (mediana de 7, 390 px, processador 4× mais lento, emulador local), 3728d26 (no ar na HML) → a343c4b:

| Tela | Código transferido | Total | Maior conteúdo visível | Salto de layout | Bloqueio |
|---|---|---|---|---|---|
| Início | 452 → 452 KB | 721 → 722 KB | 1128 → 1160 ms | 0,087 → 0,087 | 193 → 203 ms |
| Admin | 560 → 560 KB | 683 → 683 KB | 804 → 816 ms | 0 → 0 | 180 → 174 ms |

Diferenças dentro da oscilação da medição.

Certificado localmente:
- BEMVINDO10: entra na primeira compra, só nos itens não promocionais (desconto de R$ 1,10 num carrinho de R$ 52,99); recusado na segunda.
- Prêmio de fidelidade: aplicado, gravado no pedido, marcado como usado e recusado na segunda tentativa.
- Acompanhamento público com Entregas **simulado**: preparando, retirada pronta, a caminho, desatualizado, entregue, link vencido, link desativado e serviço fora do ar; a chave do link sai do endereço.
- Valores gravados em centavos por uma regra única (`src/lib/money.ts`).

Não verificado: aparelho físico, login Google real, Entregas real, dinheiro real.
