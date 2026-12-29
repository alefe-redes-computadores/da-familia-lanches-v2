# Qualidade contínua — absorção no Site (29/12/2026)

## Já existia
AGENTS.md como fonte única; proteção de vendas obrigatória na PR (testes de dinheiro, pedido, permissão, isolamento da HML, composição, fundação do Bão, eficiência); Centro de Homologação; homologação independente do Muse.

## Lacunas achadas no levantamento e o que foi feito
- 155 testes antigos fora da execução: todos voltaram (executor `scripts/run-regression-suite.cjs`, em toda PR). Sete expectativas obsoletas atualizadas com a mesma proteção; nenhum teste removido. A suíte pegou um atributo duplicado na busca.
- 23 telas/APIs sem teste: todas exercitadas nas jornadas. Comportamento com usuário autorizado: diagnósticos do Admin, envios desligados, revisão de pedido, chave Pix copiada, sinal do Bão. As demais de integração (chamadas entre servidores) só têm provada a recusa de quem não tem credencial: **parcial**.

## Mecanismos
- `test-site-governanca-qualidade.cjs`: cobertura e integridade (listas de exceção zeradas).
- `test-site-jornadas-emulador.cjs` (workflow `site-jornadas.yml`, emulador e navegador): rotas, reincidências, telas, medidas de referência, peso.
- `test-site-efetividade-protecoes.cjs`: planta 7 defeitos já reprovados e exige que a proteção reprove.

## Parecer Muse 2fb029f: achado → proteção
| Achado | Causa raiz | Correção | Proteção permanente | Antes × depois (laboratório) |
|---|---|---|---|---|
| Pix sem momento libera aceite/conclusão | Regra só valia quando o momento existia | Etapas pedem conferência; aceite no servidor; nada vira pago | pix-momento, jornada, defeito plantado | 645669c falha; atual passa |
| Cupom "futuro" aceito | Carga de teste usava +7 dias e venceu; servidor estava certo | +365 dias e renovação da carga; vigência visível no Admin | hml-seed-gate, cupom-bao-autoridade, jornada, plantado | recusado no servidor |
| Frete "a confirmar" x total fechado | Rodapé ignorava bairro fora da tabela | "Total estimado" | jornada | 645669c falha; atual passa |
| Bão: sacola virava busca de item; sem cupom | Não havia intenção de total da sacola | `baoBag` + resposta com cupom | bao-sacola-multi, jornada, plantado | responde com cupom |
| Bão perdia a 2ª pergunta | "vocês aceitam" não separava perguntas | Separador ampliado | bao-sacola-multi, plantado | responde as duas |
| Admin cortado no celular | Marca sem quebra em até 400px | Marca quebra em duas linhas | jornada a 360px | marca cortada antes |
| Números sem escopo (links) | Zero de links lido como total da loja | Texto de alcance | contrato na tela | texto presente |

## Situação por item (Q01–Q12)
| Item | Situação |
|---|---|
| Q01 Design | Parcial: fundação do Bão e medidas de vitrine/Admin |
| Q02 Regressão visual | Parcial: rolagem, texto cortado e medidas de referência em vitrine, privacidade e Admin. Não compara imagem; demais telas sem referência |
| Q03 Jornada | Parcial: compra até a etapa 1, Bão, aceite, chave Pix; falta pedido completo até a entrega e conta |
| Q04 Relações, Q05 Capacidades, Q06 Inteligência, Q08 Impacto | Parcial: testes por área |
| Q07 Desempenho | Parcial: orçamento de peso de JavaScript (vitrine e Admin); tempo não é medido na esteira |
| Q09 Cobertura | Implementado: nenhuma tela/API sem teste; profundidade varia |
| Q10 Eficácia | Implementado para 7 defeitos conhecidos; não vale para o restante |
| Q11 Integridade | Implementado para testes e esteira |
| Q12 Sucessão | Parcial: documentos e memória |

## Limites
- "Sincronizando" inconsistente e o texto exato "receita0 pedidos10 sucesso0" não foram reproduzidos. A densidade do Admin foi tratada só em parte.
- Retentativa (inserir em rota acusa mudança em outro aparelho) é do Entregas; o par bilateral não está certificado.
- O gate não julga a qualidade da tela. Jornadas não substituem homologação. Laboratório vivo de componentes não foi criado.

## Sistema de design (mandatos R19)
**Causa:** o sistema compartilhado não tinha a "ação contextual"; cada tela desenhava a sua (checkout preenchido, Admin contornado, endereço como linha solta, retentativa como botão cinza).
**Correção:** `DflContextAction` (em `components/ui/DflButton`): ícone Lucide, texto, seta; contorno dourado; tema claro no Cliente e escuro no Admin; versão compacta para ação em linha; também serve como link. Estilos isolados removidos.
**Consumidores:** checkout (horários, alterar horário, editar endereço, outro endereço, editar itens, Meus Pedidos, taxa do bairro), pedido no Admin (perguntar ao cliente) e retentativa (conversa com a loja, 3 estados).
**Achado na inspeção das capturas:** o botão bloqueado "Confira o Pix primeiro" estava desativado, mas pintado de verde pelo estilo do Admin; agora ação bloqueada é neutra em qualquer tom (conferido na jornada).
**Peso:** vitrine 1.468.283 e Admin 1.877.878 bytes, contra 1.467.977 e 1.877.222 na 645669c (mesma medição): sem diferença relevante. A primeira medição desta entrega somava errado (respostas simultâneas se sobrescreviam) e a "falha de peso" atribuída à versão antiga não vale: contra ela as jornadas originais reprovam 2 de 9 (Pix sem momento e frete/Bão).
**Proteção:** `test-site-design-acoes.cjs` (família numa só autoridade; botões fora do sistema só diminuem: 686 em 146 arquivos), 2 defeitos plantados e jornada que mede as duas telas reais (mesma altura, raio, borda, letra, ícones).
**Limites, não certificados:** o inventário migrado é uma família; os 686 botões restantes não foram revisados. O Bão mantém a autoridade própria (`BaoControls`, ação sem caixa dentro do balão). Formulários, cabeçalhos, cartões, modais e navegação não foram reconciliados nesta rodada. Não há ação "consultar cupons" no app hoje. A retentativa não foi conferida em captura.

## Pix: correção de autoridade (R19 P01–P06 / S01–S05)
- **Causa:** a trava "Pix sem momento", criada na correção do parecer M, tratou o padrão do negócio como informação ausente.
- **Correção:** `pixMomentOf` passa a responder "na entrega ou retirada" sem escolha; a trava saiu do aceite e das etapas; checkout já marca "Pagar na entrega"; antecipar virou opção (`PixOffer`/`PixAdvance`) na confirmação e em "Meus pedidos"; "Já fiz o Pix" grava só o aviso (`pixPaymentInformedAt`).
- **Proteção:** testes de momento do Pix e de venda crítica atualizados (a regra antiga foi substituída pelo dono); defeitos plantados "Pix volta a ser informação faltando" e "antecipado sai sem confirmação"; jornadas com padrão marcado, aceite sem pergunta, aviso que não paga e "Conferir Pix" contextual.
- **Limites:** o Entregas ainda não recebe o "avisou que pagou" (sem evento novo no contrato); comprovante enviado pelo WhatsApp não é registrado como recebido; V04 e V05 citadas na aprovação não chegaram a este chat; nada foi certificado em homologação.

## Comunicação sem avisos concorrentes (R19 C01–C12) e Bão contextual (S06–S13)
| Ocorrência | Antes | Agora |
|---|---|---|
| Pix antecipado sem confirmação (cartão do Admin) | alerta + linha + botão + etiqueta | etiqueta, "Conferir Pix" e botão travado |
| Cliente avisou que pagou | aviso, chave copiada e pedido de novo | uma linha; a fala do cliente vira "Aviso recebido" |
| Pix na entrega (convidado) | tratado como pendente | sem pendência |
| Explicação do Pix no checkout | parágrafo solto, opções sob "Dinheiro" | fala do Bão junto do Pix |
| Convite de instalação após o pedido | segundo botão amarelo | ação secundária |

Também: ajuda do Bão em uma linha quando o pedido está em rota; convite na conta só com histórico e sem outro aviso.
Limites: inventário de toasts, faixas e avisos de outras áreas (ex.: notificações bloqueadas e alarme de pedido novo no Admin) não foi feito; V24 não chegou em imagem; conta logada e rota sem captura própria.

## R19 — continuação terminal (29/12, tarde)

| Frente | Feito no Site | Limite honesto |
|---|---|---|
| Aviso "já paguei" | Evento `order.pix_payment_informed` ao Entregas, ligado por `DFL_SITE_PIX_INFORMED_EVENT_ENABLED` (desligado por padrão) | Só ligar depois que a HML do Entregas aceitar o tipo; par não testado |
| Comprovante | A loja registra em "Conferir Pix" (só administrador); nunca marca pago | Vem por WhatsApp: o sistema não detecta sozinho e não envia ao Entregas |
| Início | Pix pendente: um cartão; pesquisa e convite esperam | — |
| Admin | Alarme de pedido novo sem faixa concorrente; uma linha por situação do Pix | Demais toasts e faixas do Admin não inventariados |
| Padrão visual | Pedido em andamento e pedido de convidado no claro (V27); 21 rótulos espaçados removidos, com trava | Formulários e janelas sem reconstrução própria nesta rodada |
| Referências | V01–V03 e V25–V28 comparadas | V04, V05 e V24 nunca chegaram como imagem neste chat |

### Passada final de avisos (29/12, noite)

- Percorridas no laboratório as áreas do Admin: as cinco abas e os itens de Gestão que abriram. "Mensageria" e "Saúde da operação" conferidas em seguida: um aviso por situação.
- Corrigido: "Loja e horários" dizia quatro vezes que o funcionamento não estava confirmado (um deles o selo do topo, que fica); sacola repetia "adicionado".
- Decisão do executor, para não duplicar: sem botão "Quero antecipar o Pix" no Bão do checkout (a opção já está logo acima, V26); sem Bão na personalização enquanto não houver benefício concreto; sacola sem cupom aplicável segue sem Bão (V25).
- Cartão "Loja não confirmada" na aba Gestão mantido: é a porta de entrada para resolver; o selo do topo é só estado.

### Reconciliação das referências (29/12, noite) — sem mudança de código

| Ref. | Situação | Observação |
|---|---|---|
| V04 conferência do Pix no Admin | Equivalente pela descrição ("Conferir Pix", recebimento só confirmado pela loja) | Imagem não recebida neste chat |
| V05 autoridade financeira, composição e cozinha | Equivalente pela descrição (`pixMoment.ts`, `orderComposition.ts`, travas no servidor) | Imagem não recebida neste chat |
| V24 Bão na personalização | Equivalente: retirar, adicionar e anotar estão na própria tela; escolhas pedidas ao Bão chegam preenchidas; no combo há resumo do Bão | Sem cartão "Personalizar com o Bão" no lanche avulso (decisão alinhada pelo Guardian: silêncio sem contribuição útil). Conferido pelo código, sem captura do lanche avulso |
| V25–V28 | Já comparadas | Sem botões repetidos no Pix (V26) |
