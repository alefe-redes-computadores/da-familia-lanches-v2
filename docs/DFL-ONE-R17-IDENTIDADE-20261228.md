# R17 — Identidade visual unificada do Site (28/12/2026)

Autoridade: masters R06 (`brand/r06`), sem redesenho. Só homologação; sem merge nem produção. **Não publicado ainda.**

| Item | Feito | Estado |
|---|---|---|
| ID01 ícones, PWA, favicon, manifesto, notificações | já eram R06; conferidos | implementado, aguardando certificação |
| ID01 abertura | telas de abertura para iPhone instalado (`public/splash`); Android segue pelo manifesto | aguardando teste em aparelho |
| ID01 barra de status no iPhone (cliente) | passou a `default`: o texto branco ficava sobre o cabeçalho claro | aguardando teste em aparelho |
| ID02 cliente | símbolo oficial no rodapé e na foto ausente da sacola; ícones no lugar de emojis; cabeçalho, menu, login, navegação e Bão já conformes | implementado, aguardando certificação |
| ID03 Admin | **DFL COMMAND** em toda a administração (dono, 28/12/2026, manifestação expressa): web, app, cabeçalhos, login, manifesto, ícones, abertura, notificações; ícones no lugar de ✓/✦; títulos sem código interno | implementado, aguardando certificação |
| ID04 DNA compartilhado | mesmos masters e fonte única; nenhuma marca nova | conferido no código |
| ID05 HML x oficial | nome "HML · Da Família", manifesto e ícones em `public/hml`; arquivos oficiais sem marca HML | implementado; instalar na HML para conferir |
| ID06 evidências | capturas antes/depois em 320, 390 e computador, sem transbordamento | parcial: falta aparelho instalado |

`dfl-master-icon.png` (arte antiga preta e vermelha, na raiz) não é usado pelo app; mantido como patrimônio.
Gate: `scripts/test-site-r17-identidade.cjs`. O teste V19 do Admin passou a ler o nome de `src/lib/appIdentity.ts` (o nome do Admin passou a "DFL COMMAND").

## DFL COMMAND e aplicativos Android

Determinação do dono de 28/12/2026 substitui a de 23/12 (COMMAND só em notificações). Pacotes, identificadores, assinatura, endereços e dados não mudam. Clientes seguem Da Família Lanches.
Windows/desktop: só a fundação (`brand/r06/command/desktop`), sem engenharia.
A simulação da geração dos APKs achou e corrigiu um erro: o app do cliente, copiado do modelo do Admin, sairia com o nome do Admin.
Os APKs abrem os endereços oficiais: as telas internas só mudam quando o Site oficial for atualizado (não autorizado nesta rodada).

## Publicação (28/12/2026)
O dono autorizou aplicar a identidade e disponibilizar os aplicativos para atualização. Publicação só na homologação; APKs gerados pela Action a partir deste ramo. Sem merge nem produção.
