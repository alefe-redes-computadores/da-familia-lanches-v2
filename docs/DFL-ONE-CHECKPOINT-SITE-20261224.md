# Ponto de controle do Site — 24/12/2026

Para retomar em conversa nova. Ler também `AGENTS.md` (determinações) e os dois documentos abaixo, sem reauditar o que já está certificado.

## Onde está
- Repositório `da-familia-lanches-v2`, PR #188, branch `claude/dazzling-brown-nhjuyu` (espelhada em `claude/lucid-bell-5r2q6o`).
- Código: `f39533c` (todos os checks do GitHub verdes; publicação na HML `dfl-site-tracking-hml` pedida em seguida: `dpl_CM8XVdQVCEd4sHyvKbq1TfxsRAeJ`, confirmar READY).
- Publicação na HML: push com `[hml]` e criação do deploy pelo conector da Vercel. Sem merge e sem produção (HOLD).

## Estado dos requisitos
- `docs/DFL-ONE-PRE-MUSE-R10-20261224.md`: desenho × tela, adendos de 24/12 e lote cumulativo.
- `docs/DFL-ONE-RETENTATIVAS-HERANCA-20261224.md`: as 81 capturas de 21/12 classificadas.

## Falta
- Homologação do Muse e do dono (em aparelho); nada disso está certificado em aparelho.
- Retentativas pelo link público e "taxa paga": dependem de contrato novo do Entregas.
- Aviso no aparelho quando a loja decide a nova tentativa: ausente.
- Ensaio Site × Entregas ligados na HML: não feito (na última conferência não estavam ligados).
- CX e itens marcados "parcial" nos documentos acima (ex.: HS101 painéis, HS105): conferir antes de afirmar.
- Parte do Entregas é do executor do Entregas (PR #33); não editar aquele repositório.

## Verificação
Testes: todos os `node scripts/...` citados em `.github/workflows/`. Quatro falhas locais antigas: dfl-dependency-audit-summary, test-dfl-contingency-premium, test-dfl-edge-public-origin, test-fin01-bilateral (esta passa no GitHub). Laboratório: build com `NEXT_PUBLIC_DFL_EMULATOR=1` + emuladores (`tools/admin-local`).

## Atualização (24/12, ~16h30 UTC)
- HML em f39533c confirmada READY antes deste envio.
- R11 (gate visual) aplicado e testado em 2669838 (9 verificações verdes): carrossel no desenho aprovado, sacola sem falsa revisão, menos caixas, Bão no topo.
- Ensaio Site × Entregas hospedado (HS106) segue parado: faltam na HML o segredo de assinatura comum aos dois, o endereço do Entregas no Site e um segredo de automação de cada HML protegida. O lado do Site já envia o cabeçalho (062a845). Criar segredos é decisão do dono.
