# Muse 3da2be3 (HOLD) × código atual

Estados: **corrigido e conferido em laboratório** · **corrigido, sem conferência visual** · **parcial** · **não tratado** · **não aferido**. Nada aqui é homologação: falta o Muse sobre a próxima candidata.

| Achado | Estado | Evidência / o que falta |
|---|---|---|
| P0 pedido de combo incompleto na cozinha | Corrigido e conferido | Pedido sintético novo pelo fluxo normal: composição, lanche do bacon e endereço gravados, no evento de saída e no Admin. Servidor recusa porção sem lanche. Admin avisa e trava o aceite de registro incompleto. A carga fictícia antiga (`Combo Família` sem composição) grava direto, sem passar pelo servidor; não foi alterada. Não se sabe qual pedido o Muse abriu |
| P1 destino do bacon ao reabrir | Parcial | Fechar, reabrir, atualizar, editar na sacola e 2 combos iguais mantêm o destino no laboratório. Fechada a brecha do cardápio ainda não carregado. O caminho exato do Muse não foi reproduzido |
| P1 fala informal / contexto (Bão) | Conferido em laboratório com cenários próprios | CX23 no combo, busca e conversa (vocativos, gíria, "mais barato desses", retiradas, meio a meio, horário igual ao topo). As perguntas do Muse não vieram no relatório |
| P1 Bão Gestor 12/24 | Parcial | Teste de procura usa a mesma leitura do cliente; lista do Muse não recebida |
| P1 frete grátis × a calcular | Corrigido e conferido em tela | Sacola diz "Grátis, a confirmar no endereço" quando a estimativa alcança a meta |
| P1 busca Equipe/permissões | Corrigido, sem conferência visual | A entrada só existe no build da HML (leva ao Centro); o laboratório comum não a mostra |
| P1 bandeiras / crédito e débito | Parcial: depende de cadastro | Sem cadastro, o checkout diz que a loja não informou; nada foi inventado |
| P1 cupom inválido apaga o válido | Corrigido e conferido por teste do hook | Recusado mantém o aplicado; aceito substitui |
| Vagas uniformes no agendamento | Corrigido e conferido por teste | Quantidade só com reserva real |
| P2 cancelado sem motivo/estorno | Corrigido e conferido em tela | Ficha mostra o motivo ou que não há, em texto para a loja; Pix confirmado sem estorno registrado é avisado |
| P2 combos iguais | Corrigido e conferido em tela | "(1 de 2)" na fila, ficha, quadro e impressão |
| P2 alertas velhos, notificações urgentes velhas | Corrigido e conferido por teste | Pedido parado há mais de um dia sai da urgência e pede baixa. "Alertas velhos" de outras áreas não aferidos |
| P2 campanha encerrada como padrão | Corrigido e conferido em tela e teste | Abre na campanha vigente ou que ainda pode ir ao ar; rascunho com período passado vai para o fim e diz isso |
| P2 histórico 0 × relatórios (denominador) | Corrigido, sem conferência visual dos textos novos | Histórico parcial mostra "+" e "carregados"; vazio e Relatórios dizem o que cada um conta |
| P2 visual, acessibilidade e redundâncias | Parcial | Início, produto, sacola, finalização e Bão em 320 e 390 px: sem transbordo, controle sem nome, imagem sem descrição ou fonte menor que 12 px. Não é auditoria WCAG completa |
| P2 falha de mídia | Conferido em laboratório | Com imagens bloqueadas aparece o marcador de imagem indisponível, sem quebra |
| P2 mínimo/fretes confusos | Parcial | Frete conferido; o trecho exato que confundiu o Muse não veio no relatório |
| Sem conta, impressão física, responsivo/WCAG completo, desempenho | Não aferido | Checkout sem conta passou no laboratório em 390 px |
| Entregas e BOT | Não aferido | Entregas informou ler `composition`; integração publicada não certificada |


Retentativas D01–D05 (27/12/2026 UTC): ensaios de Site, Entregas (cabeça 40ac8f17 da PR 33) e robô com banco descartável local passaram. Envio real desligado.

Candidata (27/12/2026 UTC): código da c10b076 (CI 9/9) enviado à homologação do Site. No laboratório local, `full.sh` falha em sete roteiros que dependem de banco, da cópia do Entregas ou de rede; os quatro de retentativa passaram à parte, com banco descartável.
