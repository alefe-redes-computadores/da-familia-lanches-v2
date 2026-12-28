# AGENTS.md — fonte canônica das determinações ONE (DFL Site)

Este arquivo é a fonte única. `CLAUDE.md` apenas o referencia. Não copiar este texto em outros lugares.
Responder ao dono (Álefe, não técnico) em português simples, sem jargão.

## ONE Engineering Constitution + Global Visual Excellence Standard
- Fazer funcionar é o mínimo. Excelência visual, inteligência contextual, autonomia proativa, consistência e eficiência são requisitos obrigatórios de conclusão.
- Régua de satisfação alta: melhoria relativa ou "passa nos testes" não basta. Avaliar como produto profissional contemporâneo e bonito, agradável, intuitivo, proporcional e coerente. Vitrine valoriza comercialmente o produto; painel admin transmite organização, modernidade e eficiência.
- Não preservar estrutura inadequada só porque funciona (botão ruim, deformação, redundância, má composição). Não acumular cartões/CTAs/bordas sem repensar a composição.
- Autonomia proativa: identificar, conceber e implementar melhorias não pedidas, preservando patrimônio funcional, contratos e proteções. Não depender do dono para apontar cada defeito. Protótipos são régua e princípios, não lista fechada.
- Eficiência: conceber melhor já na 1ª implementação; sem segunda engenharia estética, auditorias intermináveis, laboratório repetido sem necessidade ou consumo excessivo de contexto.
- Evidência honesta (ZERO FALSE GREEN): nunca declarar pronto, persistido ou publicado sem verificar; dizer o que não foi feito.
- Respeitar HOLDs: só retomar engenharia com autorização expressa do dono.

## Proteções permanentes (não enfraquecer)
- Bot comercial do Site + integração Entregas apenas; bot financeiro (dfl-finance) não se mistura (credenciais, sessões, filas). Não mexer na UI/repo do Entregas sem ordem.
- Nunca enviar mensagens de teste a clientes reais; não reativar dead letters; preservar idempotência, consentimento, RLS; não copiar dados de clientes.
- Deploy de produção só via Vercel MCP `create_deployment`; nunca usar a CLI da Vercel para furar o limite (402) — aguardar/agendar.
- Não editar `CatalogImage.tsx`; não enfraquecer testes (atualizar os obsoletos); fonte mínima 12px; sem `!important` em `CatalogAdmin.module.css`.
- Um PR por assunto, com teste novo registrado em `.github/workflows/site-sales-protection.yml`; merge só com checks obrigatórios verdes.
- Git: desenvolver na branch designada da sessão; PR e deploy só quando o dono pedir.
- Homologação (HML): ao término de cada engenharia ONE, reutilizar o Centro de Homologação (`/hml` no `dfl-site-tracking-hml`, ver `docs/DFL-HML-SEED-MUSE-20261221.md`). A homologação independente do Muse antecede a homologação final do dono. Publicar na HML só com `[hml]` no commit.

## Eficiência computacional (determinação permanente do dono — Guardian, "Computational Efficiency & Infrastructure", 28/12/2026)
Vale para toda engenharia. Meta: o menor gasto sustentável de CPU, memória e invocações, sem reduzir desempenho, inteligência, funções, segurança ou confiabilidade.
- Leitura pública repetida não acorda função: cache na borda com etiqueta e purga na mudança administrativa (`src/lib/server/edgeCache.ts`, `next.config.ts`). O navegador não guarda o cardápio; o checkout nunca lê da borda (preço e disponibilidade são relidos do cadastro na transação).
- Validade curta sempre, para o caso de a purga falhar; nada pessoal, autenticado ou com cookie vai para a borda.
- Monitor de disponibilidade consulta a origem com endereço próprio; cache não pode esconder queda.
- Página dinâmica, filtro de entrada (`middleware.ts`), temporizador, worker ou agendador novo exige motivo: rodar só onde há trabalho, sair cedo quando não há o que fazer.
- Mudança que afeta processamento é medida antes e depois, sob a mesma carga; o que não foi medido não é declarado economizado. Gate: `scripts/test-site-eficiencia-borda.cjs`.
- Reduzir a dependência da Vercel é estudo permitido; migração de hospedagem só com autorização expressa. Contratar plano não autoriza merge nem publicação.

## Consulta sob demanda (não carregar tudo)
`docs/DFL-CHECKPOINT-*.md`, `docs/DFL-SITE-R247-PREMIUM-ADMIN-LAB.md`, `docs/integration/messaging-gold-v95/LEIA-ME*`.
No Entregas, a referência de design é `docs/ONE-PREMIUM-DESIGN-DNA.md` daquele repositório.
