# Pré-Muse R10 (24/12): desenho aprovado × tela real

Comparação em laboratório (emulador, cardápio público da HML). Não é homologação em aparelho.

| Desenho | Estado | Evidência / o que falta |
|---|---|---|
| CX topo da vitrine (menu, marca e situação ao centro) | implementado | 360 e 412 px; "Entrar" passou ao menu; a sacola fica na barra inferior |
| CX cartão de boas-vindas (Instagram) | já implementado | aparece com cupom BEMVINDO10 ativo e divulgação ligada no Admin |
| CX22 Nossa família | implementado | `/nossa-familia`, pelo menu |
| Personalização do produto | implementado | conferido em 390 px |
| B04 conversa do Bão | implementado | 320, 390, 412, 430 px; teclado só simulado por tela baixa |
| Continuidade do Bão (rascunho, leitura, produto, sacola, recarregar, Nova conversa com Desfazer) | implementado | 7 verificações × 4 larguras |
| Bão: nome único nos pontos de entrada | implementado | atalho flutuante deixou de dizer "Ajuda" |
| Privacidade da conversa no aparelho | implementado | e-mail, números, chave, endereço e nome digitados; heurística, não garantia |
| CX26 Cardápio, CX24 Funcionamento, agendamentos, cupons na vitrine | implementado | conferidos no Admin |
| CX25 central de cupons | implementado | usos e desconto por cupom, só dos pedidos carregados (rotulado) |
| CX29 fidelidade | implementado | participantes, benefícios usados e valor concedido; o programa é por pedidos, não há pontos |
| CX23 desempenho comercial | implementado, aguardando certificação | acessos, pedidos, vendas, ticket e origem; semana dos links com contagem diária (começa na publicação e o rótulo diz desde quando) |
| CX30 saúde das integrações | implementado | mapa Site × Entregas com estado real; Finance não tem ligação e é dito assim |
| CX19, CX20, CX27, CX28, CX31, B01–B03, B05 | implementado em rodadas anteriores | CX19/20/27/28 e Gestor com tela ou código conferidos; CX31 reconferido (editor em etapas com prévia, aberto em 390 px) |
| Trocar de conta e expiração da conversa | coberto por teste de regra | não exercitado em navegador nesta rodada |
| Desempenho | medido em laboratório | Home, processador 4× mais lento, mediana de 5: antes (693341e) e depois praticamente iguais (maior elemento 1,57 s → 1,58 s; abrir o Bão 680 → 675 ms; JavaScript 1322 → 1323 KB). Não é medição em aparelho nem na internet real |

## Adendos de 24/12 (cumulativos)

| Requisito | Estado | Evidência / o que falta |
|---|---|---|
| Bão: autoridade dos cadastros | implementado | pagamento sem leitura não afirma; fidelidade, retirada e cupom vêm do cadastro; ensinamento não passa na frente nem declara preço, horário, pagamento ou disponibilidade (filtro de texto: reduz, não garante) |
| Bão: continuidade natural | implementado | 34 mensagens seguidas sem "Nova conversa"; "algo doce" responde que não achou |
| Bão Gestor acionável | implementado, aguardando uso real | procura por pessoas, barreiras por assunto, pedido identificado na visita e comparação semanal; conta visitas, retenção de 14 dias; efeito de uma correção específica não é datado |
| Nova tentativa: remoção e omissão | implementado | contrato conferido contra o consumidor do Entregas f21b185b; sem ensaio hospedado |
| Cancelamento × encerramento | implementado | aviso no Admin do Site |

## Roteiro contínuo para o Muse (sem tocar em "Nova conversa")

oi · algo para 4 pessoas · até 80 reais · sem cebola · na verdade somos 5 · esse tem bacon? · quanto é · o mais caro · tira o limite · quero o Uai · muda pra 2 · tem refri? · coca · outra coisa · algo doce · n sei oq pedir · lanxe de franco · sim · não · e com bebida? · o que vem nele · muito caro · quero tirar o tomate · como faço pra personalizar · cadê meu pedido? · já paguei no pix · vocês entregam? · que horas fecha · tem cupom? · tem fidelidade? · aceita vale refeição? · quero falar com alguém · obrigado

## Antes × depois (laboratório, contra a HML 693341e)

A HML mostrava 693341e quando o dono relatou "tela igual". Na comparação: a Home muda pouco (topo); "Nossa família" era página inexistente; a conversa errava "tirar o tomate" e "muito caro".

## Lote cumulativo sobre 8e59160 (24/12/2026)
| Requisito | Estado | Evidência |
|---|---|---|
| MASTER-BA01–BA08 (cobertura × maturidade, oportunidades, aprendizado, medição) | implementado, aguardando certificação | test-site-bao-aprendizado; laboratório das telas do Gestor |
| BG01–BG10 (DNA do Gestor, resolução guiada com retorno) | implementado, aguardando certificação | idem |
| SITE-CH01/CH02 (canais por plataforma e seletor de lojas) | implementado, aguardando certificação | test-site-canais-oficiais, platform-pickup-browser |
| Controles do navegador substituídos (confirmação, seleção, horário) | implementado, inclusive campos numéricos (`AdminNumberField`) | tsc, testes do Admin e laboratório |
| Busca e Bão com a mesma compreensão ("Você quis dizer", pergunta levada ao Bão) | implementado, aguardando certificação | test-site-bao-atendimento; laboratório 390 px |
| Presenças BA-P01–P04 | compacta, prioritária (item pausado), orientação no login e conversa: implementadas; conferidas em laboratório, inclusive item pausado e login | BaoNote / BaoHint |
| Legado DFLAssist | sem texto ao cliente; nomes internos mantidos por contrato | busca no código |
| Nova tentativa Site × Entregas (remoção em `clear`) | implementado; certificado contra a regra do Entregas em a41f7c72 e 8fa54886 | test-site-redelivery e roteiro conjunto fora do CI |

| Item em falta na busca | um único aviso (Bão), sem "não achei" por cima | laboratório 390 px |
| Volta para a rua após nova tentativa | o acompanhamento diz a taxa a pagar ou que não há cobrança, só quando o Site sabe | test-site-redelivery |
