# Painel e site: o que foi feito e o que falta (20/12/2026)

Documento de passagem para a proxima conversa. Linguagem simples de proposito.

## Regras que valem sempre
- Nao mexer nas variaveis/flags de Pix copiado em producao.
- Nao enviar mensagem de teste a cliente real; nao reativar mensagens antigas.
- Nao editar `CatalogImage.tsx`. Nao enfraquecer teste: atualizar o que ficou obsoleto.
- Deploy de producao so por `mcp__Vercel__create_deployment`; se der limite diario (402), esperar. Nunca usar o atalho de linha de comando.
- Um assunto por PR, com teste novo registrado em `.github/workflows/site-sales-protection.yml`.
- Design e criterio eliminatorio: nada de "so funciona". Cartao claro, icones Lucide, textos humanos, fonte minima 12px.

## Ja entregue
- Editor "O que vem no combo" (busca, quantidade digitavel, sugestao pelo nome) - `ComboComponentsEditor`, `comboSuggest.ts`.
- Composicao visivel no modal, no carrinho e na lista do painel (`displayComposition`); carrinho nao sugere bebida se o combo ja cita uma.
- Avisos (toast) em pilha, somem sozinhos; notificacao do aparelho nao trava em "Conferindo".
- Selo da campanha (nome + desconto em vermelho), avisos do checkout com icones coloridos, cartao do Pix centralizado.
- Textos do painel sem jargao; cupons sem "0 piscando"; campanhas sem barra repetida; barra inferior confere o foco real.

## Falta fazer (por prioridade)
1. Painel - reconstruir de verdade: Cardapio (abas, ferramentas do catalogo com "ver mais"), Campanhas (acao principal quando encerrada, estado "nao salvo" unico), Cupons.
2. Painel - auditar ainda: Fidelidade, Loja e horarios, Entregas, Adicionais, Cozinha, Agendados, Expedicao, Historico, janelas compartilhadas.
3. Consolidar estilos do painel: hoje ha 3 camadas (`admin.module.css`, `admin-ui.css`, `ui/admin-foundation.css`), ~570 `!important` e ~70 classes `r###` de remendo.
4. Site - bloco "Como deseja receber avisos?" ainda pode evoluir para o desenho aprovado (procurar a referencia antes).
5. Foto do produto: armazenamento real e no GitHub (branch `dfl-media-storage-v1`); so o endereco foi escondido. Trocar para a CDN (`media.dafamilialanches.com.br`) e uma decisao de arquitetura.
6. App instalado que "recarrega ao minimizar": nao ha reload no codigo; provavel descarte de memoria do celular. Se for importante, persistir mais estado.
7. Campanha "Virada da Familia 2027": no painel, status "Agendado", inicio 26/12 (fuso America/Sao_Paulo ja e o usado).
8. Testes antigos que ja falhavam antes: r28 (assist/drawer), r32 (entrega gratis), r55 (opt-out), r235, r30, r37, r77p2, admin-v80, r294. Nao fazem parte da CI obrigatoria; revisar e atualizar.

## Como ver o painel renderizado sem login real
Emuladores Firebase (auth+firestore) em `tools/admin-local`, `seed.cjs`, build com `NEXT_PUBLIC_DFL_EMULATOR=1`, `next start -p 3111`; Playwright com Pixel 7.
