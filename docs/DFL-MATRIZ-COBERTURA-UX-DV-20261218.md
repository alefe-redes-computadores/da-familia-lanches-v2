# Matriz de cobertura UX01–UX14 e DV01–DV10 (18/12/2026)

Escrita em português simples para o dono (Álefe). Cada linha diz **o que foi feito**, **a prova** (teste, medição ou PR) e **o que ainda falta**. Onde não há prova, está escrito "sem prova".

Legenda: ✅ feito e provado · 🟡 feito em parte · ❌ não feito

> Importante: **nada disto está no ar ainda**. A Vercel bloqueou as publicações (limite de 100 por dia). Produção estava no PR #75; os PRs #76 em diante estão só na main. A publicação é o último passo.

## Contratos do mandato (UX01–UX14)

| # | Contrato | Situação | Prova | O que falta |
|---|---|---|---|---|
| UX01 | Uma só navegação (sem seletor antigo) | ✅ | Barra inferior fixa (PR #64, teste `ad02`), Gestão em diretório com "voltar" (#61 e #69, teste `ad14`). O botão "Trocar ferramenta" não existe mais no código. | Conferir no celular real (prints). |
| UX02 | Um só sistema de design | 🟡 | Cores, botão dourado só na ação principal e cartões novos seguem o padrão nas telas refeitas (Gestão, Cardápio, Histórico, Cupons, Loja, Entregas, Campanhas, Mensageria). | Telas antigas ainda têm estilos soltos (muitas regras com `!important` em Mensageria, Agendamentos, Cupons). Falta uma limpeza de estilos. |
| UX03 | Responsivo de 320 a 1440 px | 🟡 | **Site público:** navegador real em 8 larguras × 7 páginas: 0 rolagem lateral (PRs #86–#88). **Painel:** 36 telas medidas com dados fictícios; Cupons e Agendamentos saíam da tela em 320–390 px e foram corrigidos (PR #91, teste `ux03`). | 19 telas do painel aparecem vazias no teste (precisam de dados/login) e **não foram medidas**: Catálogo, Mídia, Saúde, Notificações, Cardápio avançado etc. Falta medir com prints reais. |
| UX04 | Nada de termos técnicos | ✅ | PR #71 e teste `ux04` (44 verificações): R29, R34, MSG-M5, Supabase, "fallback" trocados; cartões técnicos em "Diagnóstico avançado" recolhido. | Pode haver termo técnico novo em telas não revistas; o teste só vigia as telas listadas. |
| UX05 | Mostrar aos poucos | ✅ | Editor de campanhas em 4 etapas (#79), filtros do Cardápio recolhidos (#67), Diagnóstico avançado recolhido (#71), Gestão em grupos (#61). | — |
| UX06 | Densidade Compacto/Confortável | ✅ | Tela Preferências (#69), grava no aparelho (`dfl-admin-density-v1`), teste `ad14`. | Conferir visual no celular. |
| UX07 | Refazer por área | 🟡 | Cozinha (#63), Histórico (#66), Cardápio (#67), Cupons (#72), Loja (#73), Entregas (#74), Campanhas (#79, #84), Mensageria (#75, #85), Fidelidade (#82), Mídia (#78), Relatórios (#62), Saúde (#77). Adicionais seguem **desligados**; nada de envio habilitado. | Notificações só mudou de linguagem (#76): falta a lista de avisos (precisa de decisão do dono). Agenda semanal e Categorias só tiveram ajuste de tamanho. |
| UX08 | Busca global | 🟡 | PR #90, teste `ux08` (17 verificações): acha **pedidos já carregados** (nome, telefone, código, endereço) e as telas; sem leitura nova. | Não acha produtos, cupons nem clientes por nome; não busca pedidos antigos fora do que está carregado. |
| UX09 | Uma caixa de avisos e um aviso na tela | 🟡 | Existe um provedor único de avisos na tela do painel e um centro de notificações. | O centro de notificações é só de **preferências do aparelho**; não há lista real de avisos. Sem prova de que todas as telas usam o mesmo aviso. |
| UX10 | Ligações entre dados, sem inventar | ❌ | — | Não foi feito. A busca global (UX08) é o único passo nessa direção. |
| UX11 | Desempenho e "pulo" da tela (CLS) | 🟡 | Produção medida em 0,35. Correção da primeira visita (PR #89, teste `cls`). Simulação local: celular 0,41–0,50 → 0,001–0,05; 320 px 0,002; 1024 px 0,003; 1440 px 0,045. | Tablet 768 px ficou em 0,14 (troca da lista provisória de ofertas pela real). **Produção não foi medida de novo** (precisa publicar). |
| UX12 | Acessibilidade | 🟡 | Site: botões com nome, imagens com texto alternativo, idioma certo, alvos de 44 px (#86), textos de no mínimo 12 px em todo o cliente (#87, #88, teste que impede voltar atrás). Painel: alvos de 44 px nas telas medidas (#91). | Não foi testado com leitor de tela de verdade, nem contraste de cores medido, nem foco visível em todas as telas. |
| UX13 | Não perder nada que já funcionava | ✅ | Nenhum campo removido (testes `dv05`, `dv10`); 92 testes dos fluxos de proteção passam em todos os PRs; nenhuma escrita em produção, nenhum pedido criado, nenhuma mensagem enviada. | Testes antigos que já falhavam antes (lista no checkpoint D) continuam falhando; não foram enfraquecidos. |
| UX14 | Homologação com matriz e provas | 🟡 | Este documento. | Falta a prova final **em produção** e os prints do celular do dono. |

## Protótipos (DV01–DV10)

| # | Tela | Situação | Prova | O que falta |
|---|---|---|---|---|
| DV01 | Gestão final | ✅ | PR #61 e #69, teste `ad14`: grade de 2 colunas, cartão da loja, Preferências. | Prints reais. |
| DV02 | Cupons | ✅ | PR #72, teste `dv02`: lista compacta, "Criar cupom" no topo, menu ⋮; PR #91 ajusta toque e 320 px. | Seleção visual de produtos no cupom (se compatível) não foi feita. |
| DV03 | Loja e horários | ✅ | PR #73, teste `dv03`: um só cartão de estado. | Agenda semanal resumida não foi refeita (só ajuste de tamanho, PR #91). |
| DV04 | Entregas e taxas | ✅ | PR #74, teste `dv04`: resumo no topo. "Alto Colina" e "Alto da Colina" **não** foram unidos (sem evidência). | — |
| DV05 | Campanhas | ✅ | Editor por etapas (#79, `dv05`) e lista em cartões com situação e período (#84, `dv05b`). | — |
| DV06 | Mensageria | ✅ | Topo enxuto (#75, `dv06`) e filtros rápidos com contagem, estado vazio claro (#85, `dv06b`). Nenhum envio habilitado. | Atalhos em linhas como no desenho (Localizar, Verificar integrações…) não foram feitos; as seções existem, em outro formato. |
| DV07 | Notificações | 🟡 | PR #76, teste `dv07`: só linguagem. | A **lista de avisos** do desenho 21 não existe porque não há registro de avisos. Precisa de decisão do dono. |
| DV08 | Saúde da operação | ✅ | PR #77, teste `dv08`: sem código interno, "consulta pendente" em vez de falso verde. | — |
| DV09 | Central de mídia | ✅ | PR #78, teste `dv09`: "Armazenamento principal/Cópia de segurança"; nada é apagado. | — |
| DV10 | Editor de produto e Fidelidade | 🟡 | Editor mais claro (#81, `dv10-produto`), frase-resumo da regra de Fidelidade (#82, `dv10-fidelidade`). Adicionais **desligados**. | Gaveta única com abas e prévia lateral no computador (desenho 18) não foram feitas. |

## Pendências reais que dependem do dono
1. **Chave de push para entrega** (`DFL_CUSTOMER_DELIVERY_PUSH_ENABLED`): o código já existe, falta ligar em produção e confirmar que o app de Entregas marca "saiu para entrega".
2. **Registro de avisos reais** para a tela de Notificações (desenho 21).
3. **Prints do celular** das telas Campanhas, Mensageria, Cupons, Loja, Entregas e Mídia depois da publicação.

## Como repetir as medições
- Site público: subir o site (`next build` + `next start`) e abrir em 320, 360, 390, 412, 480, 768, 1024 e 1440 px, contando rolagem lateral, alvos menores que 44 px e textos menores que 12 px.
- Painel: `scripts/dev-visual-harness/panel.cjs` (telas reais com dados fictícios, sem login). Telas que dependem de dados aparecem vazias.
- "Pulo" da tela: observar `layout-shift` com o cardápio e a campanha de produção simulados com atraso, em aparelho sem dados guardados.

## Testes que já falhavam antes e continuam (não são obrigatórios)
`test-admin-visual-qa-v34-1`, `test-admin-visual-rebuild-v33`, `test-site-msg-m3`, `test-site-r35-conversion-care`, `test-site-r36-commerce-release-audit`, `test-site-r37-release-gate`, `test-admin-finishing-pass-v33-1`, `test-commercial-ux-final-v1`, `test-admin-mobile-feedback-v82-1`, `test-admin-premium-v1`, `test-site-v85-*`, `test-site-v86-r4-addon-contract`, `test-site-r250-assist-onboarding`, `test-site-r251-assist-nudge`, `test-site-r28-global-ux`, `test-site-r77-video-premium`.
