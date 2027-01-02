# Intervenção R19 S19 — Site (29/12/2026)

Candidata reprovada: `84b06f16773a` (HML). PR #188. Sem merge, sem produção, sem mensagens reais.
O relatório do Muse não foi encontrado; os cenários foram reconstituídos pelo mandato e pelo código.

## Por que cada caso voltou, e o que mudou

| Item | Causa | Por que os testes não pegaram | Mecanismo corrigido | Proteção nova |
|---|---|---|---|---|
| R01/R02 Pix | "Já fiz o Pix" trocava a página pelo WhatsApp; o aviso não ficava guardado; a cópia da chave sumia em 1,8 s | Conferiam texto e estado do servidor, não a navegação do navegador | Registra sem sair do pedido; comprovante é link opcional em outra aba; estado lembrado | `test-site-pix-continuidade` |
| R04 Troco | Texto livre aceito; servidor não conferia o valor | Só havia caso de valor bem escrito na tela | Leitura única (`parseChangeCents`) e recusa no servidor | `test-site-troco-agendamento` |
| R05 Agendados | Pedido seguia elegível até 24 h depois do horário | O prazo de 24 h era tratado como correto pelos testes | Vence 6 h depois do horário (decisão técnica do executor) | mesmo teste |
| R06 Estados | Visitante não recebia "pedido aceito" | Só a visão com conta era conferida | Mesma apresentação para as duas visões | `test-site-s19-estado-preferencia` |
| R07 WhatsApp | A recusa vivia só na tela | Não havia recarga no teste | Preferência guardada por conta/aparelho | `test-site-s19-estado-preferencia` |
| R08 Visual | Busca vazia com três vozes | — | Uma voz por vez | `test-site-busca-inteligente` |
| R03 Bão | Só sabia acrescentar condição; desfazer, variar e trocar eram lidos como assunto novo ou ingrediente | Os testes repetiam as frases dos pareceres anteriores | Leitura compartilhada de retirada, variação de limite, troca, retorno de assunto, grupo e dinheiro falado | `test-site-bao-correcoes-sucessivas` + defeito plantado |

## Limites conhecidos
- O Bão é regra determinística: frases fora das famílias cobertas ainda podem não ser entendidas.
- Recusa do WhatsApp fica no aparelho, não acompanha a conta em outro aparelho.
- HML do Site não reenvia sozinha a fila de avisos ao Entregas.
- Certificação hospedada (contas de teste) e em aparelho físico: não executadas por este executor (sem login).

## Gate Enforcement II (29/12/2026)

Parecer do Muse sobre a `84b06f1`, colado pelo dono. Estado por item:

| Item do parecer | Estado |
|---|---|
| "Já fiz o Pix" navegava e repetia; cópia com retorno fraco; avisos voltavam ao padrão | corrigido na `8d91eb3`; jornadas confirmam |
| Correção composta continuava em 4 pessoas | reproduzido na tela: a conta montada antes e a barra "Sua compra" ficavam com 4 pessoas. Corrigido; jornada e teste com variações |
| Pergunta do Pix junto da correção se perdia | corrigido (duas respostas) |
| Troco 20 para total 34,99 sem alerta | aviso agora aparece no próprio campo, antes de confirmar |
| Aceito na linha do tempo, "recebido" no detalhe | página inicial, faixa de convidado e pedidos vinculados passam a considerar o aceite |
| Agendados antigos (1006/1011/1013) | ver regra abaixo |
| Busca vazia | tratada na `8d91eb3` |

**Fila de avisos.** Não há agendador novo. Depois de um envio aceito pelo Entregas, o Site reenvia, após a resposta, o que ficou pendente e já venceu a espera (no máximo uma varredura por minuto por instância). Espera crescente, limite de 8 tentativas e fila de falha definitiva já existiam. Limite: sem nenhum envio novo, o pendente espera o próximo; em produção o agendamento da VPS continua como está. Protegido por `scripts/test-site-fila-recuperacao.cjs`.

**Preferência de avisos.** Fica no aparelho. Com conta, um aparelho sem escolha herda a recusa registrada no último pedido **finalizado**; visitante não tem de onde reconstruir.

**Agendamento vencido.** A regra anterior (24 h depois do horário) foi restaurada. O prazo de 6 h publicado na `8d91eb3` foi escolha do executor, sem aprovação. Decisão do dono em aberto. Antes do vencimento, o pedido atrasado aparece como "horário chegou"; agendamento futuro segue normal.

**Não certificado.** Admin, Equipe, permissões e campanhas só em testes automáticos (sem login da HML); nada em aparelho físico; fila e Pix não exercitados no par hospedado.

## Publicação final controlada (29/12/2026)

Decisão expressa do dono: depois do horário o agendado fica **atrasado**; o preparo só é barrado quando termina o expediente daquele horário (agenda e fuso da loja; dia sem expediente vale o fim do dia) e exige novo horário. Nada é regravado. Substitui a regra de 24 h descrita acima.

**Fila, o que recupera o pendente.** Produção: o agendamento que já existe na VPS chama o trabalho de integração a cada 15 min, independente de envio novo (é a recuperação definitiva). Homologação não tem agendador: recupera com envio aceito, com aviso vindo do Entregas e com o acompanhamento de um pedido, no máximo uma vez por minuto; sem nenhum acesso, espera.

Par de homologação previsto: Entregas `722a457645958f1d2d4447c4c372872429f716ec`.
