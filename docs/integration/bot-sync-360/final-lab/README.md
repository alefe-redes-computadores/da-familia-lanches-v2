# DFL BOT & SYNC 360 — certificação residual 30/11/2026

## Candidatas preservadas
Site main f1a03292699ef38b3041f8819cf922ff0f621608; Entregas main 4155c122a3b0efc001dd2a742554976f1922cf71. PRs #2 e #3 já integrados. Nenhum código de produto modificado nesta rodada.

## Execução independente
Vercel sandbox sbx_hmkf9ydkZSbuP8dOjVeMf6AHBvrg, Node v24.22.3, TypeScript 5.9.3; fontes obtidas do GitHub nos SHAs exatos, verificadas por SHA-1 de blob antes da execução, rede deny-all após instalação do TypeScript. Somente fixtures e provedor/banco simulados, sem credenciais produtivas.

- cmd_cc2044c594384d98951cf91ac48e: exit 0. Quatro suítes: templates (126 combinações), recovery, tracking, worker; compartilhamento da reserva, autorização, isolamento Finance, ausência de duplicidade, timeout, consentimento e recibos.
- test-residual-next-combined.cjs: exit 0. SHA256 183c7700b7158afa4f45d45db8b9264621ae127b65b7a87f5a7ee771633c1fe5. Worker real + endpoint Entregas real + agrupador de parada real; quatro pedidos, três paradas, conclusão parcial não avança, destinatário correto, repetição, bloqueio de revogação, revisão, validade, reordenação e kill switch.
- test-residual-pix-roundtrip.cjs: exit 0. SHA256 e5f543ff5078662cbfc92f4d11edb389aa9ebbff39eb70444ed7053f5f1a8273. Produtor Entregas real, consumidor Site real e espelho Entregas real. Concorrência, transporte interrompido, retomada, valor adulterado, flag OFF, idempotência, preservação do status.
- test-residual-site-bilateral.cjs: exit 0. Produtores Site de cadastro e aceite, persistência Entregas, consumidor reverso Site, espelho comercial Entregas, preparo/pronto, saída, próxima parada, conclusão e rejeição de regressão após terminal. Script recuperado da chamada de execução após expiração da VM, não conferido byte a byte; as evidências de saída são do sandbox original.

Reprodução: em cópia descartável do Site no SHA indicado, disponha a cópia Entregas no SHA indicado em subdiretório entregas/; instale TypeScript 5.9.3 em ambiente isolado; execute os três scripts a partir da raiz do Site (node docs/integration/bot-sync-360/final-lab/test-residual-*.cjs individualmente). Não executar contra credenciais ou serviços reais. Os mocks transacionais não substituem os testes anteriores no Firestore Emulator real e PostgreSQL descartável: Actions Site 46493101135, 46493114710, 46493114372; Entregas 46474697361 (361 suítes).

## Resultado e limites
Provas combinadas de fluxo comercial, Pix e próxima parada: PASS isolado. Provider mock não confirma entrega ao telefone. Canários V3/V5 confirmaram sete recibos reais, sem duplicidade observada. Preparo V5 foi suprimido porque estado avançou em ~1,5 s; autoridade foi exercitada em laboratório. Não declarar homologação real de tracking, Site de ponta a ponta, nem nova prova combinada do tracking com a rota Site de autoridade real. Não declarar certificação produtiva integral.

## Bloqueios de ativação
1. Domínio público configurado externamente, Vercel misconfigured:true sem A/CNAME. Links públicos canônicos não certificados. Alias interno Vercel funciona.
2. Rotação coordenada da credencial compartilhada pendente; conector não oferece gestão de secrets Edge nem SSH. Não expor valores, não improvisar override em SQL. O tracking usa chave HMAC derivada do worker token para histórico; preservar a chave HMAC legada de forma independente/compatível antes da rotação para não perder a cerca histórica. Não alterar tokens isoladamente.
3. Flags novas OFF, modo canário. Não alterar produtores ou global gate em desacordo com promoção controlada. Verificar intervalo de fallback 15min vs validade 7min sem ampliar janela; não tocar Finance/Futstatus.

Última leitura produtiva: fila aberta 0, reservas incertas 0, 7 reservas aceitas. Nenhum envio/alteração produtiva na rodada pós-renovação. Autorização do proprietário: merge/ativação após aprovação integral; não pedir outro GO se satisfeita a condição. Não confundir branch de evidência com candidata de produto ou com release ativada.
