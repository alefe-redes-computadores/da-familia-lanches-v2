const fs=require('fs');const h=fs.readFileSync('src/components/layout/header.module.css','utf8');const i=fs.readFileSync('src/components/layout/DFLAssistInvitation.module.css','utf8');const l=fs.readFileSync('src/app/legal.module.css','utf8');let n=0;
const ok=(t,v)=>{if(!v){console.error('FALHOU:',t);process.exit(1)}n++;console.log('OK A11Y:',t)};
ok('botões de ícone do topo (ajuda, menu, carrinho) com 44 px também no cabeçalho compacto',h.includes('.header .iconButton,.header[data-compact="true"] .iconButton{min-width:44px;min-height:44px}'));
ok('marca e botão Entrar com 44 px de altura',h.includes('.header .brandBlock{min-height:44px')&&h.includes('.header .login{min-height:44px}'));
ok('botão de fechar a dica de ajuda com 44 px',i.includes('.invite .close{min-width:44px;min-height:44px}'));
ok('links das páginas legais com 44 px',l.includes('.page a{display:inline-flex;align-items:center;min-height:44px}'));
ok('regras novas sem !important',!h.slice(h.indexOf('/* Acessibilidade')).includes('!important'));
console.log(`A11Y — ${n} contratos OK`);
