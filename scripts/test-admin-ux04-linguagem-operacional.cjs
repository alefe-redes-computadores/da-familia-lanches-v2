const fs=require('fs');const r=p=>fs.readFileSync(p,'utf8');let n=0;
const ok=(l,c)=>{if(!c){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK UX04:',l)};
const files=['MessagingCenterAdmin','DeliveryRatesAdmin','R29CertificationCard','R32ReadyAuditCard','R34MessagingAuditCard','VisualCampaignsAdmin'].map(f=>[f,r(`src/components/admin/${f}.tsx`)]);
const banned=['MSG-M5 ·','Investigar no Supabase','Prévia R104','R29 · Pré-voo','DFL 360 · R34','ID interno do pedido','Fallback quando'];
for(const [f,s] of files)for(const b of banned)ok(`${f} sem "${b}"`,!s.includes(b));
const m=r('src/components/admin/MessagingCenterAdmin.tsx');
ok('Diagnóstico avançado recolhido (details)',/<details className=\{styles\.advanced\}>\s*<summary><span><Settings2 size=\{17\}\/>\s*Diagnóstico avançado/.test(m));
ok('Proteção contra reenvios',m.includes('Proteção contra reenvios'));
console.log(`UX04 — ${n} contratos OK`);
