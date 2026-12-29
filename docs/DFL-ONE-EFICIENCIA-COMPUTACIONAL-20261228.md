# Eficiência computacional

## Correção separada para o site oficial (29/12/2026, preparada e testada, não publicada)

Parte do `main` (9bea23c) e reaproveita a candidata: cache público na borda com purga, filtro de entrada restrito, leitura do cardápio direto da materialização oficial, sem sondar o acompanhamento com a fila vazia.

Dois achados desta rodada:
- No site oficial, salvar um preço ainda servia uma vez o cardápio anterior (invalidação "max" do Next); com o cache na borda essa cópia ficaria 5 min. Corrigido (expira na hora e lê a materialização).
- Telas que gravam direto no banco (ordem das categorias no site oficial; funcionamento da loja na candidata) não avisavam o cache. Agora chamam `/api/admin/publicar-cardapio`.

Laboratório (emuladores, pedidos fictícios; mesma carga de 1 h, mediana de 3): 30 visitas/h 850 → 400 ms de CPU; 360 visitas/h 5.540 → 400 ms. É medida de laboratório, não de produção.

Certificado nas duas versões: preço novo na hora; checkout recusa preço antigo; pausa e reativação de produto; preço e pausa de adicional; campanha salva; gravação direta com aviso ao servidor; falha da purga limitada a 5 min com checkout já recusando; loja fechada recusa na hora. O site não tem controle de quantidade em estoque: "estoque" aqui é disponível/pausado.

Não alterados: VPS (frequência) e Cloudflare. Impacto avaliado: pedidos, pagamentos e retentativas não passam pelo cache (POST e rotas autenticadas). Enquanto o Worker da Cloudflare não for atualizado, a sondagem do cardápio pode receber cópia guardada e perceber uma queda até 5 min mais tarde. Atualizado, ela volta a consultar a origem (288 execuções/dia).

Auditoria ONE informada pelo dono: chamadas ao cardápio 321 → 3.021/semana, com o monitor em cerca de 288/dia desde 10/12 (cerca de 2.016/semana). Portanto o crescimento de chamadas é em boa parte automático; o que foi descartado antes é crescimento de visitantes.
