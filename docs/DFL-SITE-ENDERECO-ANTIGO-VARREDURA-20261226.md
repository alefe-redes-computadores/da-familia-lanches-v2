# Endereço antigo (`dafamilialanches.vercel.app`): varredura (26/12/2026)

Registro apenas. Nada em produção foi alterado, nenhum webhook foi trocado e nada foi enviado.

## Aparece ao cliente (trocar na futura publicação coordenada)
| Onde | Situação |
| --- | --- |
| Resposta automática publicada (`dfl-platforms-autoreply` v14), link "Monte seu pedido" | ainda `vercel.app`; é a única linha que difere da cópia do repositório, que já usa `.com.br` |

Como trocar preservando a resposta automática: publicar a função a partir de `integration/platform-reply-20261205/index.ts.txt`
(mesmos horários, atraso, travas e webhook; muda só o link). A candidata com recibos (`integration/delivery-receipts/`) parte dela.

## Uso interno (funciona hoje; decidir na mesma publicação, sem trocar às cegas)
| Onde | Papel | Atenção |
| --- | --- | --- |
| Resposta automática, consulta da regra no Site | endereço chamado pela função | depende de o endereço antigo continuar ativo |
| `src/lib/integration/server/platformReplySetup.ts` | o preparo do webhook só roda quando o acesso chega por `vercel.app` | visitas pelo `.com.br` não disparam o preparo, nem a futura inclusão dos recibos; corrigir antes de ligar recibos |
| `contingency/cloudflare-failover/worker.mjs` | origem da contingência | é a origem do servidor, não um link ao cliente |
| Listas de endereços aceitos (Site: robô, rastreio, fidelidade; Entregas: mensagens, loja, comissão) | aceitam os dois | manter os dois durante a transição |
| `christmasLaunchPolicy.ts`, `platformPickupLaunchPolicy.ts` | lançamentos de 05/12, já vencidos | sem efeito; limpeza futura |
| `relay.ts`, `tracking/server.ts` | regra só de homologação para `*.vercel.app` | não é o endereço antigo |

## Onde não há ocorrência
Repositório do Finance. Textos de mensagem do robô comercial (só a lista de endereços aceitos).

## Não verificado
Valores de variáveis de ambiente (só nomes são consultados), textos salvos nas configurações de produção e o robô financeiro publicado.
Cópias antigas em `docs/` e testes mantêm o endereço como histórico.
