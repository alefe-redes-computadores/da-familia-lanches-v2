# AGENTS.md — fonte canônica das determinações ONE (DFL Site)

Este arquivo é a fonte única. `CLAUDE.md` apenas o referencia. Não copiar este texto em outros lugares.
Responder ao dono (Álefe, não técnico) em português simples, sem jargão.

## ONE Engineering Constitution + Global Visual Excellence Standard
- Fazer funcionar é o mínimo. Excelência visual, inteligência contextual, autonomia proativa, consistência e eficiência são requisitos obrigatórios de conclusão.
- Régua de satisfação alta: melhoria relativa ou "passa nos testes" não basta. Avaliar como produto profissional contemporâneo e bonito, agradável, intuitivo, proporcional e coerente. Vitrine valoriza comercialmente o produto; painel admin transmite organização, modernidade e eficiência.
- Não preservar estrutura inadequada só porque funciona (botão ruim, deformação, redundância, má composição). Não acumular cartões/CTAs/bordas sem repensar a composição.
- Design DNA ONE (norma compartilhada Muse/Claude): padrão aprovado é o piso; telas novas nascem conformes (dark premium, Lucide, cores semânticas, sem caixas dentro de caixas, sem jargão, área segura). Resumo e reconciliação em `docs/DFL-ONE-DESIGN-DNA-ABSORCAO-20261221.md`.
- Autonomia proativa: identificar, conceber e implementar melhorias não pedidas, preservando patrimônio funcional, contratos e proteções. Não depender do dono para apontar cada defeito. Protótipos são régua e princípios, não lista fechada.
- Eficiência: conceber melhor já na 1ª implementação; sem segunda engenharia estética, auditorias intermináveis, laboratório repetido sem necessidade ou consumo excessivo de contexto.
- Evidência honesta (ZERO FALSE GREEN): nunca declarar pronto, persistido ou publicado sem verificar; dizer o que não foi feito.
- Respeitar HOLDs: só retomar engenharia com autorização expressa do dono.

## Design DNA sistêmico (adendo permanente — "Absolute Design DNA & Systemic Experience")
- PDFs, cadernos, protótipos e capturas aprovados são patrimônio oficial e piso de qualidade; usar o que já foi absorvido (docs/DFL-ONE-DESIGN-DNA-ABSORCAO-20261221.md), sem reiniciar leituras; absorver só o que falta.
- Aplicar o padrão de forma transversal, não só nas telas apontadas: cabeçalhos/navegação, cards, botões/seletores, tipografia/densidade, cores semânticas, ícones Lucide, modais/menus, estados vazio/carregando/erro, formulários/listas e mensagens. Remover implementações isoladas antigas em vez de somar camadas.
- Dark premium real = hierarquia, densidade equilibrada, divulgação progressiva, linguagem humana; sem código técnico/nome interno, texto truncado, contador inconsistente, alerta indevido, caixa em excesso ou área vazia sem motivo.
- Tratar a causa (autoridade dos dados, contratos, estado real), nunca só o sintoma: nenhum refinamento visual pode esconder inconsistência financeira, comercial ou operacional.
- Certificação visual = laboratório local com cenários representativos (vazio/cheio, valores pequenos/grandes, singular/plural, carregando/erro/sucesso, 360/412 px) e comparação com as referências. Sem overflow, `tsc` e CI verde NÃO bastam.
- **Inteligência de composição (determinação permanente, 22/12/2026):** antes de dar uma superfície por concluída, avaliar hierarquia e equilíbrio, densidade ao contexto, proporção foto/texto/ícone/ação, aproveitamento do espaço, redundância de informação e controle, necessidade real de cada cartão/borda/título/explicação, coerência entre jornadas e divulgação progressiva. Não transformar cada informação em cartão; premium não é excesso de caixas, sombras ou bordas. Os protótipos do Guardian ONE são piso conceitual de raciocínio, não teto: aplicar os mesmos princípios a superfícies sem desenho e eliminar defeitos equivalentes em todo o sistema, sem pedir aprovação por margem, botão ou agrupamento. Funcionalidade não substitui qualidade visual; ação de finalização nunca aparece disponível quando a operação está bloqueada; aviso de estado não se repete. Testes de apresentação legados são modernizados, mantendo as garantias funcionais.
- **Fidelidade aos desenhos aprovados (determinação permanente, 22/12/2026):** desenhos, protótipos e composições do Guardian aprovados pelo dono são referências executivas de implementação, não ilustração: devem ser incorporados ao app preservando intenção visual, estrutural, funcional e contextual; "documentado" não é "atendido". Extrapolar os princípios (hierarquia, proporção, densidade, composição, identidade, divulgação progressiva, inteligência contextual, menos redundância, linguagem natural, simplicidade) a todas as áreas; falta de desenho nunca justifica manter área inferior. Substituir estruturas/componentes/layouts antigos por inteiro quando preciso (não só ajustes de CSS sobre estrutura inadequada) e atualizar testes legados incompatíveis. Manter rastreabilidade desenho → implementação e validar a interface renderizada (larguras, estados, jornadas); overflow ok, compilação e CI verde não certificam qualidade visual.
- Aproveitar o patrimônio GPT só por incorporação seletiva (`cherry-pick -x`, sem merge integral, sem módulos transacionais); sem branches concorrentes.

## Proteções permanentes (não enfraquecer)
- Bot comercial do Site + integração Entregas apenas; bot financeiro (dfl-finance) não se mistura (credenciais, sessões, filas). Não mexer na UI/repo do Entregas sem ordem.
- Nunca enviar mensagens de teste a clientes reais; não reativar dead letters; preservar idempotência, consentimento, RLS; não copiar dados de clientes.
- Deploy de produção só via Vercel MCP `create_deployment`; nunca usar a CLI da Vercel para furar o limite (402) — aguardar/agendar.
- Não editar `CatalogImage.tsx`; não enfraquecer testes (atualizar os obsoletos, ver "Hierarquia de autoridade e governança de testes"); fonte mínima 12px; sem `!important` em `CatalogAdmin.module.css`.
- Um PR por assunto, com teste novo registrado em `.github/workflows/site-sales-protection.yml`; merge só com checks obrigatórios verdes.
- Git: desenvolver na branch designada da sessão; PR e deploy só quando o dono pedir.
- Homologação (HML): ao término de cada engenharia ONE, reutilizar o Centro de Homologação (`/hml` no `dfl-site-tracking-hml`, ver `docs/DFL-HML-SEED-MUSE-20261221.md`). A homologação independente do Muse antecede a homologação final do dono. Publicar na HML só com `[hml]` no commit.

## Hierarquia de autoridade e governança de testes (determinação permanente V2 — 22/12/2026)
Ordem de autoridade: 1) determinações expressas do dono; 2) segurança, integridade de dados e contratos operacionais legítimos; 3) Design DNA ONE e referências aprovadas; 4) arquitetura e implementações evolutivas vigentes; 5) testes compatíveis com os contratos e padrões atuais; 6) estruturas e expectativas legadas. Expectativa visual legada nunca impede evolução autorizada.
- **Testes protegem qualidade e contratos; não congelam implementações legadas.** Se uma evolução autorizada torna obsoleta uma expectativa, o executor atualiza o teste na mesma entrega, preservando ou fortalecendo a cobertura funcional e semântica, e registra a justificativa (commit/docs). Nunca devolver ao dono a decisão de "mexer em testes".
- Investigar e modernizar testes que fixam indevidamente: estrutura HTML, classes CSS, dimensões/espaçamentos, quantidade ou disposição de componentes, textos e nomes de funcionalidades substituídas, seletores de implementação legada, comportamento visual superado. Preferir testes de comportamento, acessibilidade, contrato semântico, responsividade e experiência real.
- Proibido: remover proteção legítima; alterar contrato financeiro, comercial, de autenticação, autorização, pagamento, estoque, integração ou persistência para satisfazer teste; trocar verificação real por mock incapaz de provar o comportamento; esconder componente obsoleto só para satisfazer seletor; afrouxar critério para obter CI verde.
- Autonomia visual: referências são piso, não teto; reorganizar, substituir padrões antigos e reduzir redundância sem pedir aprovação por decisão visual ordinária coberta pelo Design DNA. Ao dono ficam só decisões comerciais, operacionais e de autoridade.
- Bão é a identidade pública única do assistente comercial (sem "DFL Assist" em texto de cliente; identificadores internos mantidos por compatibilidade; sem segundo catálogo nem segunda autoridade comercial).
- Check obrigatório é conferido pelo nome: ausente ou pulado não é aprovado. Captura de laboratório não é homologação física; teste simulado não é integração real certificada.

## Consulta sob demanda (não carregar tudo)
`docs/DFL-CHECKPOINT-*.md`, `docs/DFL-ONE-CONVERGENCIA-SITE-GPT-20261221.md` (convergência com o patrimônio GPT e estado da engenharia), `docs/DFL-ONE-GOVERNANCA-TESTES-AUTORIDADE-20261222.md` (justificativas e índice de autoridade), `docs/DFL-SITE-R247-PREMIUM-ADMIN-LAB.md`, `docs/integration/messaging-gold-v95/LEIA-ME*`.
No Entregas, a referência de design é `docs/ONE-PREMIUM-DESIGN-DNA.md` daquele repositório.
