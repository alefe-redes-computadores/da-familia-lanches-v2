# Medição dos links de campanha (DC14) — 18/12/2026

Ambiente: build de produção local (`next start`), cardápio e campanhas reais de produção copiados e entregues com atraso
(cardápio 1,2 s, campanhas 2,5 s) para simular rede lenta. Nenhuma escrita, nenhum pedido.

| Link | Celular (Pixel 5) CLS / LCP | 768 px CLS / LCP | 1440 px CLS / LCP | Rolagem lateral |
|---|---|---|---|---|
| /p/bitela | 0,061 / 1,7 s | 0,031 / 1,7 s | 0,130 / 1,7 s | nenhuma |
| /p/artesanal | 0,053 / 1,7 s | 0,013 / 1,7 s | 0,122 / 1,7 s | nenhuma |
| /p/5uai | 0,053 / 1,7 s | 0,013 / 1,7 s | 0,128 / 1,7 s | nenhuma |

- Celular e tablet: CLS dentro do limite "bom" (≤ 0,1) e LCP abaixo de 2,5 s.
- Computador (1440 px): CLS 0,12–0,13, acima de 0,1. **Não é causado pelos links**: a página normal do produto
  (`/ofertas-da-familia/bitela`) mede 0,132 nas mesmas condições. É a mudança de altura da página quando o cardápio chega
  (rodapé sai da tela). Duas tentativas de reservar altura não alteraram o número e foram desfeitas.
- Pendência registrada: corrigir o CLS da página de produto no computador (fora dos links; não afeta o celular, que é a origem dos anúncios).
- Composição: Bitela e Artesanal mostram o item "1× Kuat 2L" (DC11); 5 Uai não tem componentes cadastrados.
