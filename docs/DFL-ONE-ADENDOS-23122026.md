# Adendos de 23/12/2026 (tarde) — requisitos, estado e medições

Determinações do proprietário, vinculantes (ver "Especificações aprovadas são vinculantes" no `AGENTS.md`).
Estados: **F** feito, aguarda certificação · **P** parcial · **A** ausente · **E** já existia (conferido no código).

## 1. Inteligência local e desempenho / Persistência híbrida

### Onde cada dado fica hoje

| Dado | Onde | Validade | Observação |
|---|---|---|---|
| Conversa do Bão | `localStorage` | 2 h visitante, 24 h conta | dono conferido; apaga ao sair; mascara telefone/documento/e-mail; cliente pode não guardar (F) |
| Sacola | `localStorage` (Zustand) | sem prazo; guardada por conta 72 h ao sair | preços e disponibilidade reconciliados ao abrir (E); separação por conta (F) |
| Rascunho do checkout | `localStorage` por dono, versionado | 72 h | E |
| Rascunho de produto | aba e aparelho, por dono | — | E; apagado ao sair |
| Cardápio público | `localStorage` | 30 min, marcado como não confirmado | E; nunca vale para finalizar |
| Favoritos, vistos, visitas, voz do Bão | `localStorage`/`sessionStorage`, só IDs | — | E |
| Páginas sem rede | Service Worker do cliente (sem cache de pedido ou API) | — | E |
| Preço, horário, pagamento, cupom, pedido | servidor | — | autoridade; cache nunca confirma operação |

**IndexedDB/Dexie: não adotado.** Todo o conteúdo guardado medido ficou abaixo de 20 KB e é lido inteiro de uma vez; não há
consulta, índice nem volume que justifiquem. Reavaliar se surgir histórico longo ou fila de envio. O Entregas (volume e uso offline
reais) continua com o Dexie dele.

HML × produção: origens diferentes, armazenamento separado pelo navegador.

### Medição (laboratório local, 360 px, rede 1,6 Mbps/150 ms, CPU 4× mais lenta, mediana de 5, duas rodadas alternadas)

"Antes" = candidata 8077f4a; "depois" = 43a64ec. Emuladores e dados fictícios — não é medição de produção. Nesta medição o navegador leu apenas a configuração pública do projeto real
(a compilação não apontava o cliente para o emulador); nada foi gravado.

| Medida | Antes | Depois |
|---|---|---|
| Primeira abertura (até o cardápio) | 1254–1260 ms | 1264 ms |
| Reabertura | 669–682 ms | 691–707 ms |
| JavaScript da 1ª visita | 391 KB | 389 KB |
| Abrir o Bão | 854–857 ms | 855–856 ms |
| Resposta do Bão | 198–270 ms | 232–265 ms (ruído) |
| Conversa após recarregar | não voltava | volta |
| Dados no aparelho | 18 KB | 18,8 KB |
| Memória JS | 21 MB | 17 MB |

Reabertura ~25 ms maior: pequena, perto do ruído, **não investigada**.

### Falta

- P: preferências do cliente num só lugar; personalização em andamento ligada ao Bão.
- A: medir busca, personalização, sacola, rede instável e Admin; simular cota cheia e armazenamento corrompido no navegador (coberto só em teste de unidade).
- A: memória do Bão Gestor (hoje não guarda nada).
- Remoções acumuladas contra a `main`: um arquivo apagado (`src/lib/openingHours.ts`); conferir capacidade por capacidade na certificação.

## 2. Convergência institucional Site × Entregas

### Autoridades (lido no código; Entregas em `claude/epic-fermat-is4y8s` c96a78ec)

| Informação | Site | Entregas | Situação |
|---|---|---|---|
| Horário semanal, exceções, modo (aberta/pausada), aviso | `settings/loja` | — | autoridade comercial do Site |
| Expediente, pausas, feriados, programação | — | `store/store_settings` | autoridade operacional do Entregas; **não alimenta o Site** |
| Endereço e localização | fixo no código (`businessContact.ts`) | `store/store_settings` (endereço, latitude, longitude, link) | **duas fontes** |
| WhatsApp, Instagram, Pix | fixo no código | — | **valor estático** |
| Canais de venda | `settings/officialChannels` | modos de entrega por plataforma | complementares |
| Frete, frete grátis, agendamento | Admin do Site | — | E |
| Cardápio, ingredientes, disponibilidade, cupons | Firestore do Site | — | E |

A confirmar com o executor do Entregas: se em produção os dois usam o mesmo projeto Firebase (define se basta ler ou se precisa de contrato).

### Requisitos

| Requisito | Estado |
|---|---|
| Central institucional no Admin (identidade, endereço, contatos, localização, horários, exceções, pausas, canais, pagamentos) | P: cadastro da loja criado em Funcionamento (nome, descrição, endereço, CEP, referência, mapa); horários e canais já existiam; conferido no laboratório a 360 e 320 px (salvar → rodapé e Bão); detalhes de pagamento passaram a ser cadastro (seção "Fatos comerciais dinâmicos") |
| Uma autoridade por campo, sem sincronização nos dois sentidos | P |
| Bão lê as autoridades | F para endereço, horário, canais (inclusive WhatsApp em todo o site), frete e cupom; aguarda certificação |
| Ligeiro compreende o contexto institucional | do Entregas |
| Bão Gestor aponta configuração incompleta ou contraditória e leva até ela | P: aponta faltas do cadastro e duas contradições (cartão desligado com bandeira ou vale aceito; combo à venda com item pausado); outras contradições não têm regra |
| Laboratório integrado (12 cenários do adendo) | A |

Proposta de ordem: cadastro da loja no Admin (nome, descrição, endereço, CEP, referência, localização, telefone, WhatsApp, Instagram),
com o valor atual do código como reserva → rodapé, Bão, dados para buscadores e mensagens passam a ler dele → Bão Gestor aponta
faltas e contradições. A chave Pix fica fora desse cadastro (muda dinheiro; exige decisão própria).

## Candidata cumulativa na PR #188 (ca22b8a)
Roteiros de CI locais (161 comandos e 4 blocos) e compilação aprovados; vitrine e busca conferidas a 320/390/430 px.
Retentativas: momentos "Precisamos da sua ajuda" e "A caminho de novo" feitos; pedido pelo cliente (D02) e cobrança combinada (D01) aguardam o contrato do Entregas.
Acompanhamento reutilizável (D05): Site pronto, depende do Entregas emitir `reusable_v1`. Nada publicado na HML nem em produção.

## Parecer unificado do Muse e reconciliação do Guardian (23/12/2026) — parte do Site

"F" = feito e conferido em laboratório, aguarda certificação independente. "P" = parcial. "E" = é do Entregas.

| Item | Estado | Observação |
|---|---|---|
| Troco × valor do pedido × valor recebido | F no Site | `trocoPara` é o valor que o cliente vai entregar; o recibo mostra "Troco solicitado para". Importação é E (avisado) |
| Bão: Visa/vale, frete, Pix feito, sem cartão, reclamação, elogio, comparação | F | |
| Bão: preço, tempo de entrega, troco, pagar na entrega, cupom | F | preço vem do cardápio vigente; nada fixo no código |
| Bão sem texto técnico de busca | F | |
| Preço do Bão (R$ 12) | F no código; P na HML | o cardápio fictício é corrigido na próxima publicação; produção segue o Admin |
| Horário com fonte única | F | sem horário publicado, o Bão diz o mesmo estado do topo e não inventa horário |
| Criativo sem contato real na HML | F | aguarda publicação |
| Sinônimos e frase natural na busca | F | |
| Contagens explicadas | F | |
| Fechamento do pedido sem sobreposição a 320/360 | F | o rodapé fixo cobre só o conteúdo que rola |
| Frete antes do endereço completo | P | taxa depende do bairro; a revisão com pagamento ainda pede o endereço |
| Bão Gestor visível | F | Gestão › Bão Gestor: lacunas e recados repetidos nos pedidos carregados |
| Bão Gestor: perguntas feitas ao Bão sem resposta | F | contagem de termos, sem guardar conversa (ver "Bão Gestor ampliado") |
| Ligeiro nas demais superfícies | E | |

Verificações puladas no CI (`postgres-fence`, `handler-regression`): o próprio arquivo do roteiro só as executa em ramos
específicos do bot; não se aplicam a esta mudança.

## Fatos comerciais dinâmicos (determinação do dono, 23/12/2026)

Informação mutável (bandeiras, modalidades, benefícios, operadoras, condições) é cadastro do administrador, nunca
constante nem resposta fixa. "Não informado" é diferente de "não aceito". O Bão relê a autoridade vigente, inclusive em
conversa recuperada.

| Requisito | Estado |
|---|---|
| Incluir, alterar e desativar no Admin sem novo deploy | F: Gestão › Loja e horários › Formas de pagamento (`settings/paymentFacts`); aguarda certificação |
| Desligar Pix, cartão ou dinheiro do pedido pelo Site | F: o fechamento esconde e o servidor recusa (`PAYMENT_DISABLED`); sem registro, os três valem |
| Aceito × não aceito × não informado | F: três estados; desativado conta como não informado |
| Bão relê em conversa recuperada | F: pagamento, horário, endereço, preço e ingredientes são recalculados ao exibir |
| Chave Pix, telefone e redes | P: a chave Pix segue fixa no código (muda dinheiro; exige decisão própria) |
| Regras de cada operadora (parcelas, mínimo) | P: só como texto de "condição comercial"; o fechamento não aplica regra |

## Bão Gestor: escopo integral preservado (determinação do dono, 23/12/2026)

O escopo aprovado é o dos cadernos (D50–D62, D69–D70) e o BA01–BA28. O que há hoje em Gestão › Bão Gestor (faltas de
cadastro, de cardápio e de pagamento; recados repetidos; cancelamentos por falta) é a **capacidade inicial**, não a
conclusão. O estado de cada item está em `DFL-ONE-BAO-ADMIN-BA01-BA28-20261222.md`; o que está marcado P, N ou D lá
continua em aberto.

## Configuração privada da loja
A lista de e-mails de teste saiu de `settings/loja` (leitura pública) para `store_private/testAccess`, que só o servidor lê e grava. Não exige publicar regras: a coleção cai na negação geral. A migração do campo antigo acontece na primeira abertura da tela "Funcionamento" por um administrador permanente; até lá o campo antigo continua valendo.

## Chave Pix sob o Admin
Trocada em Gestão › Loja e horários › "Chave Pix": só administrador permanente, login recente, chave digitada duas vezes, validação por tipo, confirmação, conferência de concorrência e histórico (`store_private/pix`, fora da leitura pública). Cada pedido guarda a chave que recebeu (`pixKeySnapshot`). Sem cadastro vale a chave já publicada; nada muda sozinho.

## Informativo × aplicado no fechamento
Aplicados pelo servidor: formas de pagamento ligadas/desligadas, chave Pix, horários e exceções, modo da loja, taxas por bairro e frete grátis, cupons. Só informativos (Bão conta, fechamento não cobra): bandeiras, vales, benefícios, condições e prazo de entrega; a tela do Admin diz isso. Contatos vêm da Central de canais e o endereço do cadastro da loja; os valores no código são apenas reserva até a primeira leitura.

## Bão Gestor ampliado (23/12/2026)
Feito: lacunas e contradições de cadastro; itens indisponíveis; recados repetidos; buscas sem resultado e perguntas sem resposta (contagem sem conta nem aparelho, mostra só o que se repete, apagada após 14 dias; ver "Coleta do Bão Gestor"); motivos de recusa no fechamento (dificuldade de conversão); itens que saem juntos (oportunidade, sem sugerir preço). Coleção `bao_signals` fora do alcance do navegador; texto de privacidade ganhou uma frase (o dono deve revisar). Parcial: variação com causa, ordenação de qualidade por vendas, histórico de preço praticado e itens BA marcados P/D continuam como na tabela BA01–BA28.

## Ensaio integrado das retentativas Site × Entregas (23/12/2026)
Laboratório local, dois emuladores e os dois servidores reais trocando eventos assinados (Entregas em cc101371), só dados sintéticos: 16/16 — pedido, falha, pedido do cliente, reenvio, chave errada, confirmação com taxa, aceite divergente recusado, aceite, valor intacto, repetição sem efeito, nova saída, conclusão, recusa da loja e recusa definitiva. A decisão da loja e a falha foram gravadas com as funções do Entregas pelo Admin SDK (a tela do app não foi exercitada). Não é homologação em HML.

## Experiência de entrada (23/12/2026)
`BrandOpening` (mesma linguagem do Entregas, geometria do master) nas esperas reais: sessão do Admin, acompanhamento e troca de tela. O cardápio, que já chega pronto, não ganhou tela de abertura. Admin (favicon, instalação, cabeçalho, login, Android) usa Da Família. Abertura dos apps Android derivada do master. Laboratório local, mediana de 5 (antes → depois): início LCP 552→496 ms; Admin 648→600 ms; acompanhamento 288→260 ms (diferenças dentro da variação; sem piora). Falta homologação física (launcher e abertura no S24 Ultra).

## Continuidade e sucessão (23/12/2026, fim da franquia semanal)

Interrupção por franquia **não é conclusão**. Retomar daqui; não repetir o que já está comprovado.

### Onde está
- Site: PR #188 (`claude/dazzling-brown-nhjuyu`) = `claude/lucid-bell-5r2q6o`. Código em 9f41f4b com o CI da PR verde
  (`postgres-fence` e `handler-regression` pulados por regra do próprio roteiro); este registro vem depois dele.
- Entregas: PR #33 (`claude/epic-fermat-is4y8s`, cc101371), executor próprio. Finance: fora desta etapa.
- Nada publicado na HML nem em produção; sem merge; regras de produção intactas.

### Comprovado nesta etapa
Roteiros do `site-sales-protection` em laboratório; 20 testes de navegador (um corrigido e reexecutado); ensaio integrado
Site × Entregas 16/16; identidade R06 e experiência de entrada (seções acima).

### Falta (ordem sugerida)
1. Laboratório de robustez (`tools/lab-continuidade/robustez.cjs`, incompleto): armazenamento corrompido/cheio, rede lenta,
   personalização e sacola. Até aqui: sem erro de página; busca e fluxo do produto **não** comprovados.
2. Medir busca, personalização, sacola, rede instável e Admin (seção 1, "Falta").
3. Preferências do cliente num só lugar; personalização em andamento ligada ao Bão; memória do Bão Gestor.
4. Convergência institucional: uma autoridade por campo (P), contradições entre áreas no Bão Gestor (P), laboratório dos 12 cenários (A).
5. Frete antes do endereço completo (P). Itens parciais do Bão Gestor nos cadernos (BA P/D).
6. Reconciliar item a item as especificações vinculantes antes de chamar de candidata final; pendências antigas de Admin
   (editor de produto, shell e controles) não foram reclassificadas nesta etapa.
7. Depois: uma única candidata para o Muse e publicação na HML só com autorização.

### Contratos com o Entregas
Eventos assinados; retentativas pelo contrato `redelivery_request_v1`; acompanhamento reutilizável depende de `reusable_v1`
emitido pelo Entregas; chaves de ativação desligadas até certificação. Entregas lê `settings/*` do Site: a lista de contas
de teste saiu de `settings/loja` para área privada do servidor. O Entregas cuida das aberturas dele, do Finance e do VAULT.

### Identidade ONE R06
Masters em `brand/r06/`; gerador `scripts/generate-identity-r06.py`; regras no `AGENTS.md`.

### Depende do dono
Revisar o parágrafo novo da página de privacidade (contagem de buscas e perguntas); homologação física no S24 Ultra
(ícones e abertura); autorização para HML, merge e produção. Troca da chave Pix exige administrador permanente.

## Coleta do Bão Gestor: o que entra, fica e sai (23/12/2026)

**Texto publicado na candidata (`/privacidade`)**, para revisão do dono:
> Para melhorar o cardápio, contamos por dia quais buscas não encontraram nada, quais perguntas o assistente não soube responder e por que um pedido foi recusado no fechamento. Guardamos só o termo curto (até três palavras, sem números nem e-mail), sem sua conta, telefone ou aparelho. Como é um texto que você digita, evite escrever dados pessoais nesses campos. Essas contagens são apagadas depois de 14 dias.

| Etapa | O que acontece |
|---|---|
| Coleta | Busca sem resultado (após 2,5 s parada), pergunta sem resposta (termo), código de recusa no fechamento. Até 10 termos por visita. |
| Filtro | No aparelho e no servidor: até 32 letras e 3 palavras; recusa números, e-mail e palavras de endereço/identificação. |
| Envio | Só `tipo` e `termo`; sem login, conta ou identificador. O servidor de hospedagem registra IP e rota, como em qualquer acesso; o app não grava. |
| Armazenamento | `bao_signals/{dia}`: contagem por termo, até 150 termos diferentes por tipo/dia. Navegador não lê nem grava. |
| Agregação | Admin vê 14 dias somados e só termos com 2 ou mais ocorrências. Os vistos uma vez **ficam gravados**, mas não aparecem. |
| Descarte | Documentos com 14 dias ou mais são apagados no primeiro registro do dia e a cada leitura do Admin. Sem nenhuma atividade, só na próxima. |

**Não é comprovadamente anônimo:** no laboratório, "maria silva" digitado na busca passou pelo filtro e foi gravado. Por isso o
texto não promete anonimato. Alternativa, se o dono preferir risco zero: guardar só os motivos de recusa e desligar os termos.

## Convergência institucional: laboratório do item 08 (23/12/2026)
`tools/lab-continuidade/loja-12.cjs`, servidor real no emulador com o `firestore.rules` real e dados fictícios: 11/11 — horário,
pausa, horário especial, contato, endereço, pagamento, canal, disponibilidade, dados ausentes (nada inventado), recarga após
alteração e permissões (escrita anônima e leitura das áreas privadas recusadas; APIs do Admin 401; leitura pública sem e-mail
nem chave Pix). Respostas do Bão conferidas em horário, endereço e dado ausente.
Fora deste laboratório: alterações concorrentes (só teste de unidade de `storeSettingsPatch`); propagação Site × Entregas
(**bloqueada**: o Entregas ainda não lê `GET /api/public/store`); manifestações do Ligeiro (Entregas).

## Desempenho: medição contra a produção e causa (23/12/2026)
Celular simulado, 1,6 Mbps, CPU 4x, mediana de 5 (`tools/lab-continuidade/compara.cjs`), produção `9bea23c` × candidata:
cardápio visível 1,13–1,19 s → 1,75 s (**pior**); busca 0,25–0,31 → 0,29–0,31 s; abrir produto 0,71–0,78 → 0,50 s; sacola igual;
JavaScript 349 → 410 KB. Causa do atraso: o empacotador junta estilos do painel nas folhas que o cardápio precisa antes do
primeiro desenho (8 folhas contra 4). `cssChunking: "graph"` iguala a produção (1,18 s), mas **não foi adotado**: o painel
depende da ordem atual dos arquivos (regras genéricas de `admin-ui.css` empatam com as das telas) e 40 estilos mudariam.
Caminho: antes, eliminar esses empates (base do painel com prioridade fixa). Pendente.

## Central de Conhecimento do Bão (mandato "Continuous Learning", 23/12/2026)
Desenho aprovado (3 imagens): topo do Bão Gestor, cobertura em percentual com barra, quatro categorias com cor e contagem, detalhe
com selo, ocorrências, explicação e ação. Implementado em `baoKnowledge` + `BaoGestorCard`; descobertas também no Cardápio e em
Loja e horários (`BaoContextNote`). Registros do administrador em `settings/baoKnowledge` (outros nomes e respostas oficiais, com
desligar e histórico); pagamento, horário, endereço, preço e entrega não aceitam resposta solta. Termos ignorados em
`store_private/baoIgnored`, vencem em 14 dias. Laboratório `tools/lab-continuidade/aprendizado.cjs`: 14/14 com as regras reais.
Diferença do desenho, por privacidade: o título mostra o termo (`Procuraram “alelo”`), não a pergunta inteira, que não é guardada.
Atenção: o apelido ensinado fica em documento de leitura pública (quem ensina é o administrador).
Estado: implementado, aguardando certificação independente. Parcial: não há detecção automática de "resposta insuficiente"
(o cliente não avalia respostas) nem de contradição além de cartão desligado × bandeira aceita.

## Bão: conhecimento híbrido e atendimento (mandato "Hybrid Knowledge", 23/12/2026)
| Item | Estado |
|---|---|
| 01 três camadas | implementado: orientação no código, fatos nos cadastros, contexto da conversa e do pedido |
| 02 institucional | implementado: WhatsApp, Instagram, endereço, mapa, plataformas e descrição com abrir/copiar; história só se o administrador escrever |
| 03 pagamentos | implementado: pagar antes, link (só se cadastrado), vales e bandeiras, alternativa quando recusado e a forma que consta no pedido aberto; não cobra nem confirma |
| 04 pedidos e pós-venda | parcial: orientação e encaminhamento; a solicitação/registro de ocorrência continua com a equipe |
| 05 encaminhamento | implementado: mensagem pronta e editável com a pergunta e o número do pedido quando há um só; aviso de que nada foi enviado |
| 06 conversa | parcial: abreviações, pergunta composta (até 3) e 240 caracteres (eram 100); retomada de assunto anterior não mudou |
| 07 recuperação comercial | parcial: item pausado oferece o mesmo tipo disponível; forma recusada mostra as aceitas; loja fechada, cupom e entrega como já eram |
| 08 aprendizado | integrado à Central de Conhecimento |
| 09 autoridade | `lib/one/commercialContextHelp.ts` tem lista fixa de pagamentos mas nenhuma tela o usa; contatos da conversa vêm dos cadastros (canais relidos a cada 5 min) |
| 10 laboratório | `scripts/test-site-bao-experiencia.cjs` (no CI) e `tools/lab-continuidade/conversa.cjs` 320/412 px |
Desenho do chat: estrutura e ações seguidas no tema claro já aprovado; a imagem de 23/12 mostra tema escuro — decisão do dono.

## Bão B01–B05, extensibilidade e conhecimento na nuvem (adendos de 23/12/2026)
| Requisito | Estado |
|---|---|
| B01 central (cobertura, entender a cobertura, prioridade, categorias, ensinado) | implementado aguardando certificação; "+N pontos neste mês" só aparece quando há leitura anterior gravada |
| B02 demandas (ocorrências, oportunidades, buscas/perguntas, apelido × não encontrado × informação) | implementado; "descarte fundamentado" é só ignorar, sem motivo escrito |
| B03 o que você ensinou (origem, data, estado, editar, desligar, histórico, aviso de proteção) | implementado; sem remoção definitiva do ensinamento (desligar) |
| B04 chat claro, cartões de canais, pagar antes, composta, produto | implementado aguardando certificação |
| B05 aviso no Cardápio | implementado; nas demais telas (cupons, campanhas, fidelidade, pedidos, entregas, comunicação) há só o que já existia |
| Canais novos pelo Admin (criar, renomear, pausar, ocultar, remover) com efeito ao vivo | implementado e testado com canal fictício; cliques de canal novo não entram na contagem |
| Histórico da conversa e qualidade das respostas como indicador | ver HS105 abaixo: desfechos contados; o texto das conversas não é guardado |
| Nuvem (institucional e aprendido) | já persistido no banco (`settings/*`); o aparelho só guarda a conversa |
| Entregas/Ligeiro consumir `channelStates` | o executor do Entregas informa consumo da leitura pública (commit cc388535, PR #33), só testado com resposta simulada; certificação contra a rota publicada pendente |

## HS99–HS107 e ordem única v2 do Muse (parte do Site)
| Item | Estado | Evidência |
|---|---|---|
| HS99 canais por natureza | implementado aguardando certificação | test-site-bao-experiencia; laboratório de conversa 320/412 |
| HS100 cobertura ≠ precisão | implementado: cobertura e qualidade em quadros separados, sem percentual de qualidade | laboratório do Gestor |
| HS101 carregamento | parcial: a abertura saiu da vitrine; painéis não revisados um a um | ssr sem JavaScript: 33 cartões visíveis |
| HS102 privacidade | implementado: cadastro completo só no servidor, cópia pública só com o ativo, dado pessoal recusado | laboratório com as regras reais |
| HS103 desempenho | implementado: cardápio 1,17 s × 1,10 s da versão no ar (laboratório, rede lenta, mediana de 5; antes 1,61 s) | compara |
| HS104 demais áreas | implementado em pedidos, cupons, fidelidade, entregas e mensagens; campanhas visuais já tinha | 320/412 sem estouro |
| HS105 histórico e qualidade | parcial: contagem diária de desfechos (62 dias) e "Isso ajudou?"; não há histórico de texto, de propósito | laboratório |
| HS106 Site × Entregas em HML | não feito: depende de publicar a candidata na HML (não autorizado agora) | contrato lido pelo Entregas só com resposta simulada |
| HS107 regressão | testes do CI e de navegador locais verdes; homologação independente pendente | |
| Muse A Bão transacional | respondido nos casos do parecer; comparação com nome desconhecido corrigida | laboratório |
| Muse D conversa persiste, sacola altera personalização, retiradas completas, Bão Gestor visível | já atendidos na versão atual | laboratório e código |

Rechecagem dos blocos B e C (parte do Site) na versão atual, em laboratório: sacola e primeiro passo do fechamento sem
controle coberto nem estouro em 320/390/430 (`tools/lab-continuidade/fechamento.cjs`); buscas "refrigerante" e "x salda"
com resultado; "hamburguer sem cebola" sem resultado no laboratório (cardápio fictício), a conferir na HML; Bão aponta o
cupom no segundo passo. O ajuste do criativo com telefone roda sozinho quando a HML lê o cardápio, só depois de publicada.

## 24/12: avanços cumulativos na PR #188 depois da candidata publicada na HML (693341e, preservada)
| Frente | Estado | Evidência |
|---|---|---|
| HS101 painéis: valores padrão antes da leitura (frete grátis, canais, pagamentos, cadastro) | implementado aguardando certificação | laboratório: carregam e não ficam presos |
| Cliente: endereços salvos nunca substituídos sem leitura confirmada (Conta e fechamento) | implementado aguardando certificação | test-site-estrutura-compartilhada; Conta conferida em laboratório |
| Bão: composição de item, listas de promoção e lanches, troca de ingrediente, agradecimento, "x salda" | implementado aguardando certificação | test-site-bao-perguntas-basicas; bateria na tela com o cardápio e o horário da HML |
| Bão: aviso de item ou tipo pausado nunca aparecia (recebia só os disponíveis) | corrigido | mesma bateria ("tem hot dog?", "tem simprão?") |
| DNA R06: amarelo da Da Família unificado em #FFCC24 | implementado aguardando certificação | testes de apresentação atualizados; vitrine e Bão em 390 px |

Fora destes testes: pedido e acompanhamento com conta de cliente na HML, e aparelho físico.
