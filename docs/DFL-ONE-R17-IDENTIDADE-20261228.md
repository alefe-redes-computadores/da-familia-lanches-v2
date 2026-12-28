# R17 — Identidade visual unificada do Site (28/12/2026)

Autoridade: masters R06 (`brand/r06`), sem redesenho. Só homologação; sem merge nem produção. **Não publicado ainda.**

| Item | Feito | Estado |
|---|---|---|
| ID01 ícones, PWA, favicon, manifesto, notificações | já eram R06; conferidos | implementado, aguardando certificação |
| ID01 abertura | telas de abertura para iPhone instalado (`public/splash`); Android segue pelo manifesto | aguardando teste em aparelho |
| ID01 barra de status no iPhone (cliente) | passou a `default`: o texto branco ficava sobre o cabeçalho claro | aguardando teste em aparelho |
| ID02 cliente | símbolo oficial no rodapé e na foto ausente da sacola; ícones no lugar de emojis; cabeçalho, menu, login, navegação e Bão já conformes | implementado, aguardando certificação |
| ID03 Admin | símbolo oficial (variante para fundo escuro) no lugar do ícone com nome ilegível; ícones no lugar de ✓/✦; títulos sem código interno | implementado, aguardando certificação |
| ID04 DNA compartilhado | mesmos masters e fonte única; nenhuma marca nova | conferido no código |
| ID05 HML x oficial | nome "HML · Da Família", manifesto e ícones em `public/hml`; arquivos oficiais sem marca HML | implementado; instalar na HML para conferir |
| ID06 evidências | capturas antes/depois em 320, 390 e computador, sem transbordamento | parcial: falta aparelho instalado |

`dfl-master-icon.png` (arte antiga preta e vermelha, na raiz) não é usado pelo app; mantido como patrimônio.
Gate: `scripts/test-site-r17-identidade.cjs`. O teste V19 do Admin passou a ler o nome de `src/lib/appIdentity.ts` (o nome em produção continua "DFL Admin").
