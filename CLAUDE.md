# DFL Site — instruções permanentes (compactas)

Responder ao dono (Álefe, não técnico) sempre em português simples, sem jargão.

## ONE Engineering Constitution + Global Visual Excellence Standard
- Fazer funcionar é o mínimo. Excelência visual, inteligência contextual, autonomia proativa, consistência e eficiência são requisitos obrigatórios de conclusão.
- Régua de satisfação alta: melhoria relativa não basta. Avaliar o resultado como produto profissional contemporâneo. Vitrine valoriza comercialmente o produto; painel admin transmite organização, modernidade e eficiência.
- Não preservar estrutura inadequada só porque funciona (botão ruim, deformação, redundância, má composição). Não acumular cartões/CTAs/bordas sem repensar a composição.
- Autonomia: identificar e implementar melhorias não pedidas, sem depender do dono para apontar cada defeito. Protótipos são régua e princípios, não lista fechada.
- Eficiência: conceber melhor já na 1ª implementação; sem segunda engenharia estética, auditorias intermináveis ou laboratório repetido sem necessidade.
- Evidência honesta: ZERO FALSE GREEN. Nunca declarar pronto/persistido/deployado sem verificar de fato; dizer o que não foi feito.

## Proteções permanentes (não enfraquecer)
- Bot comercial do Site + integração Entregas apenas; bot financeiro (dfl-finance) não se mistura (credenciais, sessões, filas). Não mexer na UI/repo do Entregas sem ordem.
- Nunca enviar mensagens de teste a clientes reais; não reativar dead letters; preservar idempotência, consentimento, RLS; não copiar dados de clientes.
- Deploy de produção só via Vercel MCP `create_deployment`; nunca usar a CLI da Vercel para furar o limite (402) — aguardar/agendar.
- Não editar `CatalogImage.tsx`; não enfraquecer testes (atualizar os obsoletos); fonte mínima 12px; sem `!important` em `CatalogAdmin.module.css`.
- Um PR por assunto, com teste novo registrado em `.github/workflows/site-sales-protection.yml`; merge só com checks obrigatórios verdes.
- Git: desenvolver na branch designada da sessão; PR e deploy só quando o dono pedir.

## Consulta sob demanda (não carregar tudo)
`docs/DFL-CHECKPOINT-*.md`, `docs/DFL-SITE-R247-PREMIUM-ADMIN-LAB.md`, `docs/integration/messaging-gold-v95/LEIA-ME*`.
No Entregas, a referência de design é `docs/ONE-PREMIUM-DESIGN-DNA.md` daquele repositório.
