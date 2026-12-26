const fs=require('fs');const s=fs.readFileSync('src/app/layout.tsx','utf8');let n=0;
const ok=(t,v)=>{if(!v){console.error('FALHOU:',t);process.exit(1)}n++;console.log('OK CLS:',t)};
const line=s.split('\n').find(l=>l.includes('BANNER_HINT_SCRIPT=')),src=line||'';
ok('script de dica existe e lê o registro do aparelho',src.includes('dfl-reserve-v1'));
ok('primeira visita (sem registro): usa altura padrão do banner (234 celular / 220 computador)',src.includes('r.b===undefined?(m?234:220):r.b'));
ok('primeira visita: usa altura padrão do aviso (106 celular / 89 computador)',src.includes('r.n===undefined?(m?106:89):r.n'));
ok('visita com registro "sem banner" (0) continua sem reservar espaço',src.includes('if(b>0)')&&src.includes('if(n>0)'));
// executa o script de verdade com um aparelho falso para provar o comportamento
const code=src.slice(src.indexOf("'")+1,src.lastIndexOf("'"));
const run=(store,w)=>{const attrs={},css={};const ctx={document:{documentElement:{setAttribute:(k,v)=>attrs[k]=v,style:{setProperty:(k,v)=>css[k]=v}}},localStorage:{getItem:()=>store===null?null:JSON.stringify(store)},innerWidth:w,JSON};new Function(...Object.keys(ctx),code)(...Object.values(ctx));return {attrs,css}};
let r=run(null,390);ok('1ª visita no celular reserva 234px + 106px',r.css['--dfl-banner-reserve']==='234px'&&r.css['--dfl-notice-reserve']==='106px');
r=run(null,1440);ok('1ª visita no computador reserva 220px + 89px',r.css['--dfl-banner-reserve']==='220px'&&r.css['--dfl-notice-reserve']==='89px');
r=run({m:{b:0,n:0}},390);ok('quem já viu que não há banner nem aviso não reserva nada',!r.attrs['data-dfl-banner-hint']&&!r.attrs['data-dfl-notice-hint']);
r=run({m:{b:300,n:120}},390);ok('quem já tem medida própria usa a medida própria',r.css['--dfl-banner-reserve']==='300px'&&r.css['--dfl-notice-reserve']==='120px');
const pg=fs.readFileSync('src/app/HomeView.tsx','utf8'),css=fs.readFileSync('src/app/page.module.css','utf8');
ok('ofertas informam se estão abertas (data-expanded)',pg.includes('data-expanded={showAllOffers?"true":"false"}'));
ok('tablet/computador reservam 360px para o carrossel de ofertas fechado',css.includes('@media(min-width:700px){.promoShowcase[data-expanded="false"]{min-height:360px}}'));
console.log(`CLS — ${n} contratos OK`);
