# DFL BOT & SYNC 360 — promoção controlada (Fases 0–6)
Status: **HOLD**. Este documento não autoriza nenhuma mutação produtiva. Revisar a matriz final dos PRs #2 Site e #3 Entregas antes de emitir GO. Nenhum cliente real será acionado no laboratório.

## Fase 0 — autoridade, escopo e pré-voo
- Verificar HEAD dos dois PRs, árvore final, SHA do workflow de cada gate e as mains atuais. Base R85 conhecida: Site 65b74bbe6b84f19f30e2bb5a469bbba1acc8c216; Entregas 23714e1467aa928ed3a28c83a6bba48448d8e300. Qualquer drift exige auditoria; não forçar push, não squashar evidências.
- Projeto Supabase compartilhado DFL/Finanças: DFL ONLY, FINANÇAS UNTOUCHABLE. Allowlist nominativa comprovada: public.dfl_messaging_outbox, public.dfl_tracking_provider_attempts_v1; funções dfl-messaging-worker, dfl-messaging-ingest, dfl-messaging-audit, dfl-tracking-provider-handoff. Estruturas candidatas: public.dfl_messaging_semantic_fence_v1 e RPCs dfl_bot_reserve_send_v1 (uuid,text e text,text), dfl_bot_begin_send_v1, dfl_bot_settle_send_v1, dfl_bot_settle_tracking_v1. Conferir assinaturas e schema no SQL candidato. Outros recursos somente após comprovar ownership DFL. Sem leitura de dados Finanças, sem fallback EVOLUTION_* genérico, sem alteração global de projeto ou RLS. VPS colega Futstatus fora do escopo.
- Inventariar todos os consumidores, schedulers, fast lanes, ingressos e webhooks DFL. Reconfirmar versões efetivamente ativas (referência histórica worker v53, ingest v37, audit v26, tracking handoff v33). A presença das Edge Functions não prova exclusividade da VPS.
- Critério bloqueante: nenhum gate obrigatório ausente, nenhum consumidor capaz de enviar fora da cerca, acesso de backup/restauração comprovado, configuração de DFL Evolution 8081 comprovada sem tocar Finance Evolution 8080. Preview não é automaticamente ambiente isolado.

## Fase 1 — backup lógico obrigatório, ANTES da primeira mutação
- Somente depois de GO produtivo específico, capturar código integral das quatro Edge Functions ativas, imports, arquivos, metadados de autenticação, versão, referências de secrets (nunca valores), SHA-256.
- Exportar snapshot consistente das tabelas DFL afetadas para armazenamento privado controlado pelo proprietário; preservar payloads, status, locks, tentativas, recibos, registros incertos, chaves semânticas, histórico e identidade. Exportar schema, tipos, constraints, índices, RLS, políticas, grants, triggers e RPCs dependentes. Registrar horário, contagem, hash, completude e método de restauração. Testar restauração descartável sem conexão produtiva.
- Não colocar backup, telefone, token, URL de tracking ou dados de cliente em Git, CI público, chat ou URL pública. Se o conector não permitir captura consistente, privada e completa, bloquear promoção e obter exportação autorizada por canal seguro. Este pacote NÃO contém backup produtivo e NÃO afirma que backup já foi efetuado.

## Fase 2 — preparar interrupção e conciliação
- Inventariar pendentes, processing, sent, dead_letter, locks, recibos e tracking attempts. Desativar consumidores antigos de forma coordenada somente com GO. Suspender POSTs até reconciliar tentativas em voo; nunca inferir não envio por ausência de recibo. Não apagar histórico.
- Conferir colisões de identidade e aliases de etapa; reconciliar registros históricos sem reenvio automático. Revisar casos reservados sem início de tentativa vs attempt_started/uncertain. Confirmar política de recuperação antes de liberar qualquer etapa.
- SQL candidato semantic-reservation.PROPOSAL.sql: exclusivamente novas estruturas/funções, sem DROP/TRUNCATE/DELETE em massa. Validar schema já existente, assinaturas, privilégios, locks, concorrência e idempotência no PostgreSQL descartável. CREATE IF NOT EXISTS não substitui conferência de estrutura.
- Preservar switches existentes e planejar OFF inicial dos novos DFL_BOT_ACCEPTANCE_SYNC_ENABLED, DFL_BOT_RECOVERY_ENABLED, DFL_BOT_MARKETPLACE_KITCHEN_ENABLED, DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED, DFL_BOT_PIX_SYNC_ENABLED, DFL_BOT_SHARED_FENCE_ENABLED. Conferir nomes reais e camada de cada flag no código final.

## Fase 3 — integrar código com receptores compatíveis
- Após GO explícito, publicar receptores compatíveis antes de ativar produtores: Entregas recebe order.updated/acceptanceOnly e order.payment_confirmed; Site recebe delivery.payment_confirmed e o envelope manual de recuperação. Ambos os PRs devem estar aprovados na mesma matriz de contratos. Merge só das árvores certificadas, flags OFF; validar build, aliases e receptores sem tráfego de cliente. Não pressupor ordem antiga R85 para contrato novo. Se ambos necessitarem receptor simultâneo, deploy de compatibilidade primeiro, ativação somente após ambos READY.

## Fase 4 — banco e Edge Functions
- Após Fases 0–3 verificadas, aplicar a SQL aditiva autorizada, conferir grants/RLS e invariantes; sem novas estruturas financeiras. Implantar somente candidatos DFL: docs/integration/r85-worker/ingest.ts.txt, docs/integration/bot-sync-360/worker.ts.txt, tracking-provider/index.ts.txt e policy.ts.txt. dfl-messaging-audit permanece intacta enquanto não houver candidato específico comprovado.
- Verificar código/versão implantada, configuração isolada, kill switches e que ambos Worker e tracking passam pela mesma reserva. Não permitir coexistência de emissor legado sem cerca com emissor novo. Não usar credenciais Finance. Revisar resultado de aceitação do provedor vs confirmação de entrega.
- Rollback: suspender envios e produtores novos; retornar código apenas com compatibilidade de consumidores e cerca mantida. Nunca remover ledger, recibo ou evidência de tentativa; não reativar emissor que contorne a reserva. Não executar SQL destrutiva para rollback.

## Fase 5 — canário controlado, novo GO específico
- Somente número do proprietário explicitamente autorizado, pedido sintético, sem cliente real. Testar DDD 55, nacional e internacional, troca A→B→A em fixture, aceite sem consentimento, preparo/pronto, retirada, entrega, próxima parada, tracking, Pix confirmado, revogação, conclusão, desfazer/refazer; verificar ausência de envio externo indevido, duplicação e cobrança obsoleta.
- Provar linkPreview:false na Evolution real, recibos, eventual status de entrega, falha/restart/reconciliação. Não confundir HTTP 2xx com entrega ao aparelho. Guardar evidência sanitizada; nenhum número/token/link de cliente em relatório.

## Fase 6 — rollout
- Novo GO explícito após canário. Expandir progressivamente somente consentidos; monitorar falhas e latência, contagem por etapa, recibos, divergências Site↔Entregas, cobrança, mensagens duplicadas e estados incertos.
- Em divergência, suspender envios sem desfazer pedido, pagamento, estoque ou histórico. Finanças intocado em todas as fases. Não fazer saneamento em massa; inventário de duplicatas em leitura e propostas reversíveis por ID, com autorização separada.

## Limites e condições de saída
- O inventário histórico real de clientes depende de exportação Firestore privada autorizada. A ferramenta candidata opera offline, não é evidência de execução produtiva.
- Homologação Evolution/VPS, entrega WhatsApp, link preview real, boot e inventário de emissores externos ainda precisam de evidência. Matriz R85 residual é independente.
- Conferir lacunas de atomicidade entre gravação do Pix/contato e outbox, seleção de etapas não enviadas, autorização tardia do Site, tracking inicial manual e equivalência integral do Padrão Ouro. Se qualquer requisito obrigatório estiver sem prova, a release NÃO é certificada integralmente.
- HOLD MERGE / SQL / EDGE DEPLOY / VPS / EVOLUTION / REAL WHATSAPP / FLAGS até GO explícito.
