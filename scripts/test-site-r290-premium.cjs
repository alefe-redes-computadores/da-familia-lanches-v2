require("./lib/feature-source.cjs");
'use strict';
/* R290: visual read-only, assertions of actual source; no network/Firestore/order creation */
const fs=require('node:fs');
const assert=require('node:assert/strict');
const ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const files={
 assist:'src/components/layout/DFLAssist.tsx',
 offers:'src/components/layout/DFLAssistOffers.tsx',
 floating:'src/components/layout/DFLAssistFloatingNudge.tsx',
 shell:'src/components/layout/AppShell.tsx',
 assistCss:'src/components/layout/DFLAssist.module.css',
 shellCss:'src/components/layout/AppShell.module.css',
 footerCss:'src/components/layout/Footer.module.css',
 pageCss:'src/app/page.module.css',
};
let n=0;const ok=(v,detail)=>{assert.ok(v,'R290: '+detail);n++};
for(const key of ['assist','offers','floating','shell']){
  const code=read(files[key]);
  const ast=ts.createSourceFile(files[key],code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  ok(ast.parseDiagnostics.length===0,'AST TSX: '+key+' '+ast.parseDiagnostics.map(x=>x.messageText).join(';'));
  const translated=ts.transpileModule(code,{fileName:files[key],compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS},reportDiagnostics:true});
  ok(!(translated.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error),'transpile '+key);
}
const a=read(files.assist),o=read(files.offers),f=read(files.floating),sh=read(files.shell);
const css=read(files.assistCss),sc=read(files.shellCss),fc=read(files.footerCss),pc=read(files.pageCss);
ok(a.includes('<DFLAssistOffers onFindProduct={search}')&&a.includes('tour ?'),'busca antes de guia'); // conversa é o padrão; o guia só quando pedido
ok(o.includes('<DFLAssistHelpDesk query={turn.text}')&&!a.includes('<DFLAssistHelpDesk'),'ajuda e acoes por disclosure'); // ajuda só aparece quando o cliente pede
ok(o.includes('O WhatsApp é atendimento, não confirma nem cria um pedido'),'disclaimer WhatsApp preservado');
ok(a.includes('Não é atendimento por IA generativa') && a.includes('role="dialog"') && a.includes('aria-modal="true"'),'sem prometer IA e acessibilidade');
ok(o.includes('onOpenProduct(')&&a.includes('openProductFromAssist'),'detalhe produto navegavel');
ok(a.includes('acquireCommerceScrollLock(document)') && a.includes('lock.release()') && a.includes('event.key === "Escape"') && a.includes('prior.focus({ preventScroll: true })'),'foco, Escape, scroll restaurados'); // trava de rolagem compartilhada
ok(o.includes('placeholder="Pergunte ao Bão…"') && o.includes('aria-label="Enviar ao Bão"'),'campo e acao cabem no celular');
ok(o.includes('useBaoContinuity(') && o.includes('aria-label="Ajustar o pedido"'),'filtros progressivos sem perder estado'); // filtros viraram ajustes da conversa, com contexto mantido
ok(o.includes('aria-label="Atalhos"') && o.includes('className={styles.composer}'),'busca acima dos atalhos'); // campo fixo no rodapé da conversa
ok(o.includes('productLookup') && o.includes('onOpenProduct('),'CTA abre produto real');
ok(o.includes('useCatalog({ sellable: true, withRelations: true })') && o.includes('source === "hybrid"'),'catalogo autoritativo preservado');
ok(o.includes('ausência no preparo. Se for alergia, confirme com a equipe.'),'aviso de ingrediente preservado');
ok(o.includes('bundleItems') && o.includes('productLookup'),'composicao verificavel, recolhida');
ok(!/createCustomerOrder|addToCart\(|runTransaction\(|setDoc\(|addDoc\(|fetch\(/.test(o),'assist sem venda, Firebase ou rede direta');
ok(f.includes('IntersectionObserver') && f.includes('data-dfl-campaign-footer') && f.includes('footerNear'),'convite nao tampa rodape');
ok(f.includes('removeAttribute("data-dfl-footer-near")') && f.includes('observer.disconnect()'),'observer limpo no unmount');
ok(f.includes('prefers-reduced-motion') && f.includes('sessionStorage.getItem(sessionKey)'),'animacao por sessao e motion reduzido');
ok(sh.includes('data-dfl-route={pathname === "/" ? "home" : "other"}') && sh.includes('<MobileBottomNav />'),'home isolada, nav intacta');
ok(sc.includes('data-dfl-route="home"') && sc.includes('padding-bottom:0') && sc.includes('scroll-padding-bottom:calc(108px'),'shell corrige gap preservando anchor da nav');
ok(pc.includes('padding-bottom:calc(130px') && pc.includes('.page .content{padding-bottom:clamp(24px,5vw,44px)}'),'home retira reserva acumulada; legado mantido');
ok(f.includes('|| footerNear ||'),'atalho home nao cobre rodape'); // o convite some perto do rodapé, em vez de só ignorar o toque
ok(fc.includes('safe-area-inset-bottom') && fc.includes('padding-bottom:calc(94px') && fc.includes('.legal{color:#bcbcbc}'),'rodape legivel, nav protegida');
ok(css.includes('.askField{position:relative;flex:1;min-width:0') && css.includes('.send{flex:none;display:grid;place-items:center;width:44px;height:44px'),'filtros e campo responsivos');
ok(css.includes('.close{margin-left:auto;flex:none;display:grid;place-items:center;width:44px;height:44px'),'cabecalho compacto, fechar acessivel');
ok(a.includes('window.visualViewport') && css.includes('prefers-reduced-motion:reduce'),'viewport baixa e motion'); // teclado aberto acompanhado pelo visualViewport
console.log(`R290 PREMIUM: ${n} verificacoes locais APROVADAS (sem rede, Firestore, mensagens ou vendas).`);
