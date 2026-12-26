# Infraestrutura, mídia e borda — comprovação de 22/12/2026

Leituras públicas e somente leitura. Nada externo foi alterado. Medições de rede feitas a partir dos EUA (bordas IAD/EWR): latência no Brasil **não** foi medida.

## Mídia (comprovado)
- A migração para R2 + CDN **já está ativa na produção**: o envio novo grava no R2 (espelho no GitHub) e a leitura tenta `media.dafamilialanches.com.br` primeiro.
- As 44 imagens antigas do manifesto conferem byte a byte (SHA-256) no CDN e no espelho. Miniaturas: 47 de 47 respondem pelo CDN.
- O GitHub é espelho/reserva e endereço gravado no banco (proposital, para permitir voltar versão). Não apagar.
- Central de Mídia (inventário, retirada registrada, órfãos) já existe no Admin. Não reconstruir.

## Melhorias na candidata
- Personalização, sacola e sugestões do Bão usam a miniatura (360 px, ~22 KB em média) em vez da foto grande (~225 KB).
- 15 produtos pausados apontam para `.png/.jpg` que não existem (hoje devolvem uma página no lugar da foto). Redirecionamento interno para o `.webp` equivalente; dados do cardápio intactos.

## Ajustes externos preparados (exigem autorização do dono)
1. **Página inicial guardada 4 h no celular.** Com `Accept: text/html`, `/` sai da Cloudflare com `cache-control: max-age=14400` (a origem pede 0). Depois de publicar, clientes podem ver a versão antiga. O endereço com `www` faz o mesmo. Ajuste: regra de cache "respeitar a origem" para as páginas HTML.
2. **Fotos antigas no CDN com 4 h** (`max-age=14400`). O nome carrega o conteúdo, então podem valer 1 ano: regra de cache só para `media.` + `/catalog/*`.
3. **Tiered Cache** (gratuito) para reduzir buscas repetidas na origem.
4. Arquivos `/_next/static/*` não são guardados na Cloudflare (`DYNAMIC`); a Vercel já os guarda. Ganho pequeno; medir do Brasil antes.

Não aplicar cache compartilhado a `/api/*`, `/admin`, `/acompanhar`: hoje corretos (`no-store`/`DYNAMIC`).

## Backups no R2 (estado real)
- A rotina diária está na branch `lab/dfl-backup-automation-r4-20261203` (roda na VPS; não está na principal). O estado atual da VPS não foi verificado.
- Retenção de 30 dias (Bucket Lock): **documentada**; é configuração do painel, não verificável por aqui.
- **Não há exclusão nem limite de capacidade implementado.** A auditoria semanal só informa o total; a regra "3 mais recentes + 90 dias" é apenas proposta. O volume cresce sem teto.
- Mídia ocupa poucas dezenas de MB; quem pode consumir a franquia são os backups. Ver o tamanho em Cloudflare → R2 → `dfl-backup` → Metrics. O espaço é compartilhado com o laboratório do VAULT.

## Desempenho (laboratório, celular 360 px, CPU 4x, 4G lento, 3 rodadas de 9)
| | LCP (ms) | Bloqueio (ms) |
|---|---|---|
| principal | 4700–4912 | 347–463 |
| candidata anterior | 3696–3944 | 394–537 |
| com chegada do cardápio em transição | 3824–3904 | 358–420 |

O ganho de bloqueio está perto do ruído; não é uma solução do bloqueio residual (o maior trecho é o cálculo do horário da loja na abertura).

O custo medido é a criação única do formatador de data com fuso (cerca de 45–97 ms com CPU 4x); os 31 dias seguintes somam poucos ms. Não foi trocado por cálculo caseiro, para não arriscar o aberto/fechado.
