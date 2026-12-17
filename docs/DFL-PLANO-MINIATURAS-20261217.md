# Plano: miniaturas geradas no envio de mídia (17/12/2026)

Objetivo: as miniaturas de 100–126 px da home (cerca de 4,4 MB de imagens ao rolar) usam o arquivo de 1254 px (220–290 KB cada). Gerar uma versão pequena (~360 px, ~10–20 KB) no envio da foto e usá-la nos cards.

## Por que não é uma troca simples (achados no código)
1. **Mídia é endereçada por conteúdo.** `src/lib/integration/server/r2Media.ts` (`validMediaBytes`) exige que o hash SHA-256 no nome da chave seja o hash dos bytes (`catalog/<stem>-<sha256 64 hex>.webp`; regex em `src/lib/mediaReference.ts`). Logo, a chave da miniatura **não pode ser derivada** da chave da foto principal: precisa ser armazenada.
2. **O produto guarda uma única URL** (`image`). Normalização em `src/lib/catalog.ts` (`normalizeRemoteProductRecord`), sanitização no servidor em `src/app/api/admin/catalog/route.ts` (campos conhecidos), tipo `Product` em `src/data/products.ts`.
3. **Aposentadoria de mídia:** `queueMediaRetirement(... productRetirement(id, anterior.image, novo.image))` em `/api/admin/catalog` aposenta a foto antiga quando é trocada (`src/lib/mediaRetirement.ts`, `src/lib/integration/server/mediaRetirementQueue.ts`). Uma miniatura que não aparece nessas listas seria tratada como órfã.
4. **`CatalogImage.tsx` não pode ser alterado** (3 gates fazem grep no texto). Ele já aceita `src` + `fallbackSrc`: passar a miniatura como `src` e a foto original como `fallbackSrc` dá fallback automático se a miniatura não existir.
5. O CDN não redimensiona (`/cdn-cgi/image/...` responde 404), e redimensionar com o otimizador do Next foi evitado de propósito pelo projeto (`unoptimized` para mídia gerenciada).

## Desenho proposto (sem custo novo, sem dependência nova)
- **Dado:** campo opcional `thumbImage` (string, mesma forma de URL gerenciada) no produto. Ausente = comportamento atual.
- **Envio (cliente):** em `uploadProductImage` (`src/components/admin/CatalogAdmin.tsx`), depois de `prepareCatalogImage`, gerar também uma miniatura com o mesmo canvas (largura 360, webp, qualidade ~0,8; função nova em `src/lib/catalogImageClient.ts`). Enviar as duas por `/api/admin/catalog-image`.
- **Servidor:** `src/app/api/admin/catalog-image/route.ts` aceita `variant=thumb` (limite menor, ex. 64 KB; mesmo `validWebpBytes`; chave `catalog/<stem>-<sha256>.webp` como hoje, só que com `productId` + sufixo `-t` dentro do limite de 56 caracteres do stem). Responde com o caminho da miniatura. Persistir `thumbImage` em `/api/admin/catalog` (sanitização + `productRetirement` passa a considerar `thumbImage` antigo/novo).
- **Leitura:** novo componente fino (ex. `CatalogThumb`) que chama `CatalogImage` com `src={product.thumbImage ?? product.image}` e `fallbackSrc={product.image}`; usar nos cards da home (`src/app/page.tsx`), carrinho e lista de pedidos. Página do produto continua com a imagem grande.
- **Produtos existentes (47):** botão no painel ("Gerar miniaturas dos produtos") que, **com o dono logado**, busca cada imagem por `/api/public/media/<chave>` (mesma origem, sem CORS), reduz no canvas, envia como miniatura e salva `thumbImage` pela rota existente. Mostrar prévia e contagem antes de gravar. Eu não gravo em produção.
- **Regras do Firestore:** o catálogo é escrito pela API (admin SDK), então não exige mudar `firestore.rules`; confirmar em `firestore.rules` (bloco `CatalogoProdutos`) antes.

## Testes a escrever/atualizar
- Unidade: gerar miniatura (tamanho e tipo), `productRetirement` com `thumbImage`, normalização/sanitização do campo, `CatalogThumb` com fallback.
- Manter verdes: `test-dfl-infrastructure-r3`, `test-dfl-storage-resilience-r1`, `release-gate-catalog-v43`, `test-site-product-image-preload`.
- Medir antes/depois: bytes de imagem ao rolar a home (hoje ~4,4 MB em 40 imagens).

## Riscos
- Mexe no fluxo de fotos e na aposentadoria de mídia: fazer em PR próprio, com revisão atenta ao `productRetirement`.
- Ordem segura: (1) campo + leitura com fallback (nada muda sem `thumbImage`), (2) envio gera miniatura, (3) botão de preenchimento retroativo.
