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
