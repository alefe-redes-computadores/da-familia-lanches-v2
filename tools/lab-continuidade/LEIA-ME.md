# Roteiros de laboratório (guardados para continuidade)

Só emuladores e dados sintéticos; não são testes de CI. Antes de rodar, trocar os marcadores `__SITE__`, `__ENTREGAS__`,
`__LAB__` (pasta temporária) e `__FIREBASE_TOOLS__` pelos caminhos da máquina e definir `DFL_LAB_ADMIN_EMAIL` com a conta
do seed local. Os segredos nos arquivos são fictícios, só do laboratório.

- `lab.sh <app> <porta> <script...>`: emuladores + seeds + `next start` (exige `NEXT_PUBLIC_DFL_EMULATOR=1 npm run build`).
- `outer.sh` / `inner.sh` / `rehearsal.cjs`: ensaio integrado das retentativas Site × Entregas (rodar `outer.sh` dentro do
  `emulators:exec` do Entregas, projeto `demo-dfl-entregas-lab`; antes, `npm ci` no Entregas em cc101371).
- `entrada.cjs`: tempo de abertura (mediana de 5).
- `robustez.cjs`: armazenamento corrompido/cheio e rede lenta. **Incompleto**: falta trocar o nome do botão do produto para
  "Ver e personalizar …" e conferir o resultado da busca.
