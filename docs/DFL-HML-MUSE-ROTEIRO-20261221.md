# Roteiro de homologação do Muse — Site HML

Ambiente: `https://dfl-site-tracking-hml.vercel.app` (homologação isolada; Firebase `dfl-finance`). Acesso: Protection Bypass da Vercel + conta Google de teste, entregues pelo proprietário por canal privado. **Nenhum segredo neste documento.**

## Limites (não ultrapassar)
- Somente o Site HML. Nunca a produção (`dafamilialanches.com.br`), o Finance ou o Entregas de produção.
- Dados fictícios marcados `hmlSynthetic`; não existe cliente real. Não usar dados pessoais reais.
- Nada envia WhatsApp, cobra ou toca Supabase. O acompanhamento do pedido (`/acompanhar`) está **desligado**; o painel de administrador está fora do escopo (exige a conta do proprietário).
- Não executar "Preparar dados", "Restaurar cenários" ou "Reset seguro" no `/hml` (exige o administrador); pedir ao proprietário.

## Cenários disponíveis (5, todos preparados)
Loja aberta e horários · Entrega, bairros e frete · Frete grátis e mínimos · Agendamento de pedidos · Fidelidade e benefícios. Dados: 14 pedidos sintéticos (7 situações), 5 cupons (HML10, HML5OFF; inativo, expirado e futuro como casos negativos). Cardápio, combos, adicionais e campanhas vêm do código do Site.

## O que homologar
Vitrine e Design DNA Master (mobile e desktop, tema claro/escuro, contraste, fonte mínima 12px); carrinho e combos; cupons válidos e inválidos; frete e mínimo por bairro; agendamento; benefícios de fidelidade; login com a conta de teste; "Meus pedidos" da conta de teste; textos de erro e estados vazios.

## Relato
Para cada achado: tela, passos, esperado × obtido, captura. Separar: defeito, melhoria visual, dúvida. A homologação final física é do proprietário e vem depois da do Muse.
